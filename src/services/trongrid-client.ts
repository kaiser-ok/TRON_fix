import axios, { AxiosInstance } from 'axios';
import { AccountInfo } from '../types';

const DEFAULT_BASE_URL = 'https://api.trongrid.io';
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

export class TronGridClient {
  private client: AxiosInstance;
  private requestCount = 0;
  private lastRequestTime = 0;
  private minIntervalMs = 100; // Rate limit: 10 req/sec

  constructor(apiKey?: string, baseUrl?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers['TRON-PRO-API-KEY'] = apiKey;
    }

    this.client = axios.create({
      baseURL: baseUrl || DEFAULT_BASE_URL,
      headers,
      timeout: 10000,
    });
  }

  async getAccount(address: string): Promise<AccountInfo | null> {
    await this.rateLimit();

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const response = await this.client.post('/wallet/getaccount', {
          address,
          visible: true,
        });

        const data = response.data;

        // Empty response means account doesn't exist on chain
        if (!data || !data.address) {
          return null;
        }

        return {
          address: data.address,
          balance: data.balance || 0,
          txCount: data.net_usage || 0,
          isActive: true,
        };
      } catch (err: any) {
        if (attempt < MAX_RETRIES - 1 && this.isRetryable(err)) {
          await this.sleep(RETRY_DELAY_MS * (attempt + 1));
          continue;
        }
        // On final attempt failure, return null rather than throwing
        return null;
      }
    }
    return null;
  }

  async getAccountTransactionCount(address: string): Promise<number> {
    await this.rateLimit();

    try {
      const response = await this.client.get(
        `/v1/accounts/${address}/transactions`,
        { params: { limit: 1 } }
      );
      return response.data?.meta?.page_size || 0;
    } catch {
      return 0;
    }
  }

  private async rateLimit(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed < this.minIntervalMs) {
      await this.sleep(this.minIntervalMs - elapsed);
    }
    this.lastRequestTime = Date.now();
    this.requestCount++;
  }

  private isRetryable(err: any): boolean {
    if (!err.response) return true; // Network error
    const status = err.response.status;
    return status === 429 || status >= 500;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
