import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { KnownAddress } from '../src/types';

const TRONSCAN_API = 'https://apilist.tronscanapi.com/api/account/list';
const OUTPUT_PATH = path.join(__dirname, '../data/known-addresses.json');
const PAGE_SIZE = 100;
const TOTAL_PAGES = 100; // 10,000 addresses
const DELAY_MS = 500;

async function fetchAddresses() {
  const apiKey = process.env.TRONSCAN_API_KEY || '';
  const allAddresses: KnownAddress[] = [];

  console.log('Fetching top addresses from Tronscan...');

  for (let page = 0; page < TOTAL_PAGES; page++) {
    const start = page * PAGE_SIZE;
    console.log(`Fetching page ${page + 1}/${TOTAL_PAGES} (start=${start})...`);

    try {
      const response = await axios.get(TRONSCAN_API, {
        params: {
          sort: '-balance',
          limit: PAGE_SIZE,
          start,
        },
        headers: apiKey ? { 'TRON-PRO-API-KEY': apiKey } : {},
        timeout: 15000,
      });

      const data = response.data;
      if (!data || !data.data || data.data.length === 0) {
        console.log('No more data, stopping.');
        break;
      }

      for (const account of data.data) {
        allAddresses.push({
          address: account.address,
          rank: allAddresses.length + 1,
          balance: account.balance || 0,
          txCount: account.totalTransactionCount || 0,
        });
      }

      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, DELAY_MS));
    } catch (err: any) {
      console.error(`Error fetching page ${page + 1}: ${err.message}`);
      if (page > 0) {
        console.log('Saving what we have so far...');
        break;
      }
      throw err;
    }
  }

  console.log(`Fetched ${allAddresses.length} addresses. Saving to ${OUTPUT_PATH}...`);
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(allAddresses, null, 2), 'utf-8');
  console.log('Done.');
}

fetchAddresses().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
