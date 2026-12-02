import { beforeAll, afterAll } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.APP_ENV = 'test';
process.env.DATABASE_URL = ':memory:';
process.env.TRON_MAINNET_ENDPOINT = 'https://api.trongrid.io';
process.env.TRON_NILE_ENDPOINT = 'https://nile.trongrid.io';
process.env.TRON_SHASTA_ENDPOINT = 'https://api.shasta.trongrid.io';

beforeAll(() => {
  // Ensure no real API key is accidentally used in tests.
  process.env.TRONGRID_API_KEY = '';
});

afterAll(() => {
  // no-op
});