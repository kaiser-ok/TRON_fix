import { Router, Request, Response } from 'express';
import { isValidChecksum } from '../../core/address-validator';
import { correctAddress, sanitizeInput } from '../../core/ocr-corrector';
import { computeConfidence } from '../../services/scoring';
import { AddressDB } from '../../services/address-db';
import { TronGridClient } from '../../services/trongrid-client';
import { Candidate, VerifyResponse } from '../../types';

const router = Router();
const addressDB = new AddressDB();
const tronGrid = new TronGridClient(process.env.TRONGRID_API_KEY);

router.post('/verify', async (req: Request, res: Response) => {
  const { address } = req.body;

  if (!address || typeof address !== 'string') {
    res.status(400).json({ error: 'Missing or invalid "address" field' });
    return;
  }

  const sanitized = sanitizeInput(address);
  const checksumValid = isValidChecksum(sanitized);

  let candidates: Candidate[] = [];

  if (checksumValid) {
    // Address is valid — verify on chain and return high confidence
    const accountInfo = await tronGrid.getAccount(sanitized).catch(() => null);
    const isKnown = addressDB.isKnownAddress(sanitized);

    const confidence = computeConfidence({
      checksumValid: true,
      editDistance: 0,
      ocrConfusionCount: 0,
      isKnownAddress: isKnown,
      isActiveAccount: !!accountInfo,
    });

    candidates.push({
      address: sanitized,
      confidence,
      editDistance: 0,
      corrections: [],
      isKnownAddress: isKnown,
      accountInfo,
    });
  } else {
    // Try to correct the address
    const rawCandidates = correctAddress(address);

    // Score and enrich each candidate
    const enriched = await Promise.all(
      rawCandidates.slice(0, 10).map(async (raw) => {
        const isKnown = addressDB.isKnownAddress(raw.address);
        let accountInfo = null;

        // Only query TronGrid for top candidates to save API calls
        try {
          accountInfo = await tronGrid.getAccount(raw.address);
        } catch {
          // Skip on failure
        }

        const confidence = computeConfidence({
          checksumValid: true,
          editDistance: raw.corrections.length,
          ocrConfusionCount: raw.ocrConfusionCount,
          isKnownAddress: isKnown,
          isActiveAccount: !!accountInfo,
        });

        return {
          address: raw.address,
          confidence,
          editDistance: raw.corrections.length,
          corrections: raw.corrections,
          isKnownAddress: isKnown,
          accountInfo,
        } as Candidate;
      })
    );

    // Sort by confidence descending
    candidates = enriched.sort((a, b) => b.confidence - a.confidence);
  }

  // Split into verified (on-chain) and unverified (checksum-only)
  const verified = candidates.filter(c => c.accountInfo?.isActive);
  const unverified = candidates.filter(c => !c.accountInfo?.isActive);

  const best = verified.length > 0 ? verified[0] : unverified[0] || null;

  const response: VerifyResponse = {
    input: address,
    checksumValid,
    verified,
    unverified,
    bestMatch: best ? best.address : null,
    overallConfidence: best ? best.confidence : 0,
  };

  res.json(response);
});

export default router;
