import * as fs from 'fs';
import * as path from 'path';
import { KnownAddress } from '../types';

const DEFAULT_DB_PATH = path.join(__dirname, '../../data/known-addresses.json');

export class AddressDB {
  private addresses: Map<string, KnownAddress> = new Map();
  private loaded = false;

  constructor(private dbPath: string = DEFAULT_DB_PATH) {}

  load(): void {
    if (this.loaded) return;

    try {
      const raw = fs.readFileSync(this.dbPath, 'utf-8');
      const list: KnownAddress[] = JSON.parse(raw);
      for (const entry of list) {
        this.addresses.set(entry.address, entry);
      }
      this.loaded = true;
    } catch {
      // If file doesn't exist or is invalid, start with empty DB
      this.loaded = true;
    }
  }

  isKnownAddress(address: string): boolean {
    this.ensureLoaded();
    return this.addresses.has(address);
  }

  getAddressRank(address: string): number | null {
    this.ensureLoaded();
    const entry = this.addresses.get(address);
    return entry ? entry.rank : null;
  }

  getAddressInfo(address: string): KnownAddress | null {
    this.ensureLoaded();
    return this.addresses.get(address) || null;
  }

  getCount(): number {
    this.ensureLoaded();
    return this.addresses.size;
  }

  save(addresses: KnownAddress[]): void {
    const sorted = [...addresses].sort((a, b) => a.rank - b.rank);
    fs.writeFileSync(this.dbPath, JSON.stringify(sorted, null, 2), 'utf-8');
    this.addresses.clear();
    for (const entry of sorted) {
      this.addresses.set(entry.address, entry);
    }
    this.loaded = true;
  }

  private ensureLoaded(): void {
    if (!this.loaded) this.load();
  }
}
