import { isValidChecksum, isBase58Char, getBase58Chars, isValidFormat } from './address-validator';
import { getConfusionCandidates, isConfusionPair, NON_BASE58_MAP } from './ocr-confusion-matrix';
import { Correction, Candidate } from '../types';

const BASE58_CHARS = getBase58Chars();
const TRON_ADDRESS_LENGTH = 34;

interface RawCandidate {
  address: string;
  corrections: Correction[];
  ocrConfusionCount: number;
}

export function sanitizeInput(input: string): string {
  // Remove whitespace, zero-width chars, and other invisible characters
  let cleaned = input.replace(/[\s\u200B\u200C\u200D\uFEFF]/g, '');

  // Replace non-Base58 characters with most likely Base58 equivalent
  const chars = [...cleaned];
  for (let i = 0; i < chars.length; i++) {
    if (!isBase58Char(chars[i]) && NON_BASE58_MAP[chars[i]]) {
      chars[i] = NON_BASE58_MAP[chars[i]][0]; // Use most likely replacement
    }
  }
  cleaned = chars.join('');

  return cleaned;
}

export function correctAddress(input: string, maxEditDistance: number = 2): RawCandidate[] {
  const sanitized = sanitizeInput(input);

  // If already valid, return immediately
  if (isValidChecksum(sanitized)) {
    return [{
      address: sanitized,
      corrections: [],
      ocrConfusionCount: 0,
    }];
  }

  const candidates: RawCandidate[] = [];

  const lengthDiff = sanitized.length - TRON_ADDRESS_LENGTH;

  // Handle length errors
  if (lengthDiff === 1) {
    // 35 chars — try deleting 1 position
    candidates.push(...tryDeletion(sanitized));
  } else if (lengthDiff === -1) {
    // 33 chars — try inserting 1 char
    candidates.push(...tryInsertion(sanitized));
  } else if (lengthDiff === 2 && maxEditDistance >= 2) {
    // 36 chars — try deleting 2 positions
    candidates.push(...tryDoubleDeletion(sanitized));
  } else if (lengthDiff === -2 && maxEditDistance >= 2) {
    // 32 chars — try inserting 2 chars
    candidates.push(...tryDoubleInsertion(sanitized));
  } else if (lengthDiff !== 0) {
    // Too far off to correct
    return [];
  }

  // Only do substitution corrections for exact-length addresses
  if (sanitized.length === TRON_ADDRESS_LENGTH) {
    // Phase 1: Single character substitution
    const singleCandidates = trySingleCharCorrection(sanitized);
    candidates.push(...singleCandidates);

    // Phase 2: Double character substitution (only if requested and no single matches)
    if (maxEditDistance >= 2 && candidates.length === 0) {
      const doubleCandidates = tryDoubleCharCorrection(sanitized);
      candidates.push(...doubleCandidates);
    }
  }

  // Sort: fewer corrections first, more OCR confusion matches first
  candidates.sort((a, b) => {
    if (a.corrections.length !== b.corrections.length) {
      return a.corrections.length - b.corrections.length;
    }
    return b.ocrConfusionCount - a.ocrConfusionCount;
  });

  return candidates;
}

function trySingleCharCorrection(address: string): RawCandidate[] {
  const candidates: RawCandidate[] = [];
  const chars = [...address];

  for (let pos = 0; pos < chars.length; pos++) {
    const original = chars[pos];

    // Try OCR confusion candidates first (more likely corrections)
    const confusionChars = getConfusionCandidates(original);
    const allChars = new Set<string>(confusionChars);

    // Then add all remaining Base58 chars
    for (const ch of BASE58_CHARS) {
      if (ch !== original) allChars.add(ch);
    }

    for (const replacement of allChars) {
      if (replacement === original) continue;

      chars[pos] = replacement;
      const candidate = chars.join('');

      if (isValidChecksum(candidate)) {
        candidates.push({
          address: candidate,
          corrections: [{ position: pos, from: original, to: replacement, type: 'substitution' as const }],
          ocrConfusionCount: isConfusionPair(original, replacement) ? 1 : 0,
        });
      }
    }

    chars[pos] = original; // Restore
  }

  return candidates;
}

function tryDoubleCharCorrection(address: string): RawCandidate[] {
  const candidates: RawCandidate[] = [];
  const chars = [...address];

  for (let pos1 = 0; pos1 < chars.length - 1; pos1++) {
    const orig1 = chars[pos1];

    // For position 1, try confusion chars first
    const confusion1 = getConfusionCandidates(orig1);
    const chars1 = buildReplacementSet(orig1, confusion1);

    for (const rep1 of chars1) {
      chars[pos1] = rep1;

      for (let pos2 = pos1 + 1; pos2 < chars.length; pos2++) {
        const orig2 = chars[pos2];

        const confusion2 = getConfusionCandidates(orig2);
        const chars2 = buildReplacementSet(orig2, confusion2);

        for (const rep2 of chars2) {
          chars[pos2] = rep2;
          const candidate = chars.join('');

          if (isValidChecksum(candidate)) {
            const c1isConfusion = isConfusionPair(orig1, rep1);
            const c2isConfusion = isConfusionPair(orig2, rep2);
            candidates.push({
              address: candidate,
              corrections: [
                { position: pos1, from: orig1, to: rep1, type: 'substitution' as const },
                { position: pos2, from: orig2, to: rep2, type: 'substitution' as const },
              ],
              ocrConfusionCount: (c1isConfusion ? 1 : 0) + (c2isConfusion ? 1 : 0),
            });

            // Early exit: if both are OCR confusion pairs, this is very likely correct
            if (c1isConfusion && c2isConfusion && candidates.length >= 1) {
              chars[pos2] = orig2;
              chars[pos1] = orig1;
              return candidates;
            }
          }
        }
        chars[pos2] = orig2;
      }
    }
    chars[pos1] = orig1;

    // Limit search to avoid excessive computation
    if (candidates.length >= 10) break;
  }

  return candidates;
}

function tryDeletion(address: string): RawCandidate[] {
  // Address is 35 chars — try removing each position to get 34
  const candidates: RawCandidate[] = [];

  for (let pos = 0; pos < address.length; pos++) {
    const candidate = address.slice(0, pos) + address.slice(pos + 1);
    if (isValidChecksum(candidate)) {
      candidates.push({
        address: candidate,
        corrections: [{
          position: pos,
          from: address[pos],
          to: '',
          type: 'deletion' as const,
        }],
        ocrConfusionCount: 0,
      });
    }
  }

  return candidates;
}

function tryInsertion(address: string): RawCandidate[] {
  // Address is 33 chars — try inserting a Base58 char at each position to get 34
  const candidates: RawCandidate[] = [];

  for (let pos = 0; pos <= address.length; pos++) {
    for (const ch of BASE58_CHARS) {
      const candidate = address.slice(0, pos) + ch + address.slice(pos);
      if (isValidChecksum(candidate)) {
        candidates.push({
          address: candidate,
          corrections: [{
            position: pos,
            from: '',
            to: ch,
            type: 'insertion' as const,
          }],
          ocrConfusionCount: 0,
        });
      }
    }
  }

  return candidates;
}

function tryDoubleDeletion(address: string): RawCandidate[] {
  // Address is 36 chars — try removing 2 positions to get 34
  // C(36, 2) = 630 combinations — very fast
  const candidates: RawCandidate[] = [];

  for (let pos1 = 0; pos1 < address.length - 1; pos1++) {
    for (let pos2 = pos1 + 1; pos2 < address.length; pos2++) {
      const candidate = address.slice(0, pos1)
        + address.slice(pos1 + 1, pos2)
        + address.slice(pos2 + 1);

      if (isValidChecksum(candidate)) {
        candidates.push({
          address: candidate,
          corrections: [
            { position: pos1, from: address[pos1], to: '', type: 'deletion' as const },
            { position: pos2, from: address[pos2], to: '', type: 'deletion' as const },
          ],
          ocrConfusionCount: 0,
        });
      }
    }
    if (candidates.length >= 10) break;
  }

  return candidates;
}

function tryDoubleInsertion(address: string): RawCandidate[] {
  // Address is 32 chars — try inserting 2 Base58 chars to get 34
  // C(33, 2) × 58² ≈ 1.8M — similar to double substitution
  const candidates: RawCandidate[] = [];

  for (let pos1 = 0; pos1 <= address.length; pos1++) {
    for (let pos2 = pos1; pos2 <= address.length + 1; pos2++) {
      for (const ch1 of BASE58_CHARS) {
        // Build string with first insertion
        const partial = address.slice(0, pos1) + ch1 + address.slice(pos1);

        for (const ch2 of BASE58_CHARS) {
          const candidate = partial.slice(0, pos2) + ch2 + partial.slice(pos2);

          if (isValidChecksum(candidate)) {
            candidates.push({
              address: candidate,
              corrections: [
                { position: pos1, from: '', to: ch1, type: 'insertion' as const },
                { position: pos2, from: '', to: ch2, type: 'insertion' as const },
              ],
              ocrConfusionCount: 0,
            });

            if (candidates.length >= 10) return candidates;
          }
        }
      }
    }
  }

  return candidates;
}

function buildReplacementSet(original: string, confusionChars: string[]): string[] {
  // OCR confusion candidates first, then remaining Base58 chars
  const set = new Set<string>(confusionChars);
  for (const ch of BASE58_CHARS) {
    if (ch !== original) set.add(ch);
  }
  return [...set];
}
