export interface Correction {
  position: number;
  from: string;
  to: string;
  type: 'substitution' | 'deletion' | 'insertion';
}

export interface AccountInfo {
  address: string;
  balance: number;
  txCount: number;
  isActive: boolean;
}

export interface Candidate {
  address: string;
  confidence: number;
  editDistance: number;
  corrections: Correction[];
  isKnownAddress: boolean;
  accountInfo?: AccountInfo | null;
}

export interface VerifyResponse {
  input: string;
  checksumValid: boolean;
  verified: Candidate[];
  unverified: Candidate[];
  bestMatch: string | null;
  overallConfidence: number;
}

export interface KnownAddress {
  address: string;
  rank: number;
  balance?: number;
  txCount?: number;
}

export interface DecodedAddress {
  prefix: number;
  payload: Buffer;
  checksum: Buffer;
}

export interface ScoringFactors {
  checksumValid: boolean;
  editDistance: number;
  ocrConfusionCount: number;
  isKnownAddress: boolean;
  isActiveAccount: boolean;
}
