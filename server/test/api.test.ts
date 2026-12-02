import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('REST API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows GitHub Pages origins via CORS and rejects unknown origins', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'https://nialthony.github.io');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://nialthony.github.io');

    const denied = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(denied.status).toBe(403);
  });

  it('GET /api/health reports read-only and non-custodial posture', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.phase1).toBe('read-only');
    expect(res.body.privateKeyHandling).toMatch(/never/);
  });

  it('GET /api/networks lists all networks and only configures USDT on mainnet', async () => {
    const res = await request(app).get('/api/networks');
    expect(res.status).toBe(200);
    const mainnet = res.body.networks.find((n: { id: string }) => n.id === 'mainnet');
    const nile = res.body.networks.find((n: { id: string }) => n.id === 'nile');
    expect(mainnet.usdtContract).toBe('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    expect(nile.usdtContract).toBeNull();
  });

  it('rejects invalid TRON addresses before any network call', async () => {
    const res = await request(app).get('/api/wallet/not-an-address/overview');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/wallet/scan validates body', async () => {
    const res = await request(app).post('/api/wallet/scan').send({ address: 'bad', network: 'mainnet' });
    expect(res.status).toBe(400);
  });

  it('GET /api/wallet/scan/demo is clearly synthetic and needs no network', async () => {
    const res = await request(app).get('/api/wallet/scan/demo');
    expect(res.status).toBe(200);
    expect(res.body.scanId).toMatch(/^demo-/);
    expect(res.body.disclaimer).toMatch(/DEMO MODE/);
    expect(res.body.overview.dataSources[0].note).toMatch(/Synthetic/);
  });

  it('GET /api/reports/:id returns 404 for unknown report', async () => {
    const res = await request(app).get('/api/reports/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('rejects private-key material in any API body', async () => {
    const res = await request(app)
      .post('/api/wallet/scan')
      .send({ address: 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7', network: 'mainnet', privateKey: 'abc' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Private keys and seed phrases are never accepted/);
  });

  it('performs a full mocked scan with balances, permissions, and resources', async () => {
    const address = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
    const account = {
      address,
      balance: 12_345_678,
      create_time: 1700000000000,
      latest_opration_time: 1700000100000,
      owner_permission: {
        type: 0,
        id: 0,
        permission_name: 'owner',
        threshold: 1,
        keys: [{ address, weight: 1 }],
      },
      active_permission: [
        {
          type: 2,
          id: 2,
          permission_name: 'active0',
          threshold: 1,
          operations: '0200000000000000000000000000000000000000000000000000000000000000',
          keys: [{ address, weight: 1 }],
        },
      ],
    };
    const accountResource = {
      freeNetLimit: 600,
      freeNetUsed: 100,
      EnergyLimit: 0,
      EnergyUsed: 0,
      NetLimit: 0,
      NetUsed: 0,
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/wallet/getaccount')) return jsonResponse(account);
      if (url.endsWith('/wallet/getaccountresource')) return jsonResponse(accountResource);
      if (url.endsWith('/wallet/getchainparameters')) return jsonResponse({ chainParameter: [{ key: 'getTransactionFee', value: 1000 }, { key: 'getEnergyFee', value: 420 }] });
      if (url.includes('/transactions/trc20')) return jsonResponse({ success: true, data: [] });
      if (url.includes('/transactions')) return jsonResponse({ success: true, data: [] });
      if (url.endsWith('/wallet/triggerconstantcontract')) {
        return jsonResponse({ result: { result: true }, constant_result: ['0000000000000000000000000000000000000000000000000000000000000000'] });
      }
      return jsonResponse({}, 404);
    });

    const res = await request(app).post('/api/wallet/scan').send({ address, network: 'mainnet', persist: true });
    expect(res.status).toBe(200);
    expect(res.body.address).toBe(address);
    expect(res.body.overview.trxBalanceTrx).toBe('12.345678');
    expect(res.body.permissions.owner.threshold).toBe(1);
    expect(res.body.permissions.actives[0].operations[0].name).toBe('TransferContract');
    expect(res.body.resources.bandwidth.freeAvailable).toBe(500);
    expect(res.body.risk.score).toBe(0);
    expect(res.body.disclaimer).toMatch(/point-in-time snapshot/i);

    const report = await request(app).get(`/api/reports/${res.body.scanId}?format=json`);
    expect(report.status).toBe(200);
    expect(report.headers['content-disposition']).toMatch(/attachment/);

    const csv = await request(app).get(`/api/reports/${res.body.scanId}?format=csv`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('TRX');

    const html = await request(app).get(`/api/reports/${res.body.scanId}?format=html`);
    expect(html.status).toBe(200);
    expect(html.text).toContain('TRON Rescue Engine');
  });

  it('handles API failures gracefully without fabricating data', async () => {
    const address = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => jsonResponse({ error: 'down' }, 503));
    const res = await request(app).post('/api/wallet/scan').send({ address, network: 'mainnet', persist: false });
    expect(res.status).toBe(200);
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect(res.body.overview).toBeNull();
    expect(res.body.risk).not.toBeNull();
    expect(res.body.disclaimer).toMatch(/can change/i);
  });
});