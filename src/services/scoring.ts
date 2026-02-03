import { ScoringFactors } from '../types';

// Scoring weights
const CHECKSUM_VALID_BONUS = 0.5;
const EDIT_DISTANCE_PENALTIES: Record<number, number> = {
  0: 0.4,   // No correction needed
  1: 0.2,   // Single character fix
  2: 0.0,   // Double character fix
};
const OCR_CONFUSION_BONUS_PER_CHAR = 0.1;
const KNOWN_ADDRESS_BONUS = 0.2;
const ACTIVE_ACCOUNT_BONUS = 0.1;

export function computeConfidence(factors: ScoringFactors): number {
  let score = 0;

  // Checksum validation is the strongest signal
  if (factors.checksumValid) {
    score += CHECKSUM_VALID_BONUS;
  }

  // Fewer edits = higher confidence
  const editPenalty = EDIT_DISTANCE_PENALTIES[factors.editDistance];
  if (editPenalty !== undefined) {
    score += editPenalty;
  }

  // OCR confusion pairs increase confidence (expected errors)
  score += Math.min(factors.ocrConfusionCount, 2) * OCR_CONFUSION_BONUS_PER_CHAR;

  // Known address is a strong positive signal
  if (factors.isKnownAddress) {
    score += KNOWN_ADDRESS_BONUS;
  }

  // Active on-chain account
  if (factors.isActiveAccount) {
    score += ACTIVE_ACCOUNT_BONUS;
  }

  // Clamp to [0, 1]
  return Math.min(1.0, Math.max(0, score));
}
