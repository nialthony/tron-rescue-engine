import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { validateRescueParties, appendAudit } from '../src/services/rescueService.js';
import { getRepository, setRepositoryForTests, Repository, AuditRecord, ReportRecord } from '../src/db/index.js';

const app = createApp();
const FROM = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
const TO = 'TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E';

class MemoryRepo implements Repository {
  reports = new Map<string, ReportRecord>();
  audits: AuditRecord[] = [];
  saveReport(r: ReportRecord) { this.reports.set(r.id, r); }
  getReport(id: string) { return this.reports.get(id); }
  appendAudit(e: AuditRecord) { this.audits.push(e); }
  listAudit(limit: number) { return this.audits.slice(-limit).reverse(); }
  close() { /* no-op */ }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('Phase 2 security', () => {
  beforeEach(() => {
    setRepositoryForTests(new MemoryRepo());
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    setRepositoryForTests(null);
  });

  it('validates source/destination parties and rejects identical addresses', () => {
    expect(validateRescueParties('mainnet', FROM, TO)).toEqual([]);
    expect(validateRescueParties('mainnet', FROM, FROM)).toContain('Destination address must not be identical to the source address.');
    expect(validateRescueParties('mainnet', 'bad', TO).length).toBeGreaterThan(0);
  });

  it('exposes emergency warnings and never advertises automatic broadcast', async () => {
    const res = await request(app).get('/api/rescue/warnings');
    expect(res.status).toBe(200);
    expect(res.body.warning).toMatch(/may be controlled by an unauthorized party/);
    expect(res.body.privateKeyInput).toBe(false);
    expect(res.body.automaticBroadcast).toBe(false);
  });

  it('requires explicit confirmation and disclosure for submission', async () => {
    const res = await request(app)
      .post('/api/rescue/submit')
      .send({ network: 'mainnet', signedTransaction: { txID: 'a'.repeat(64), raw_data: {}, signature: ['sig'] }, confirmed: false, disclosureAccepted: false, expectedTxId: 'a'.repeat(64) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/explicit confirmation/i);
  });

  it('rejects unsigned transactions at submission', async () => {
    const res = await request(app)
      .post('/api/rescue/submit')
      .send({ network: 'mainnet', signedTransaction: { txID: 'a'.repeat(64), raw_data: {} }, confirmed: true, disclosureAccepted: true, expectedTxId: 'a'.repeat(64) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no signature/i);
  });

  it('blocks submission when the signed txID differs from the reviewed proposal', async () => {
    const res = await request(app)
      .post('/api/rescue/submit')
      .send({
        network: 'mainnet',
        signedTransaction: { txID: 'a'.repeat(64), raw_data: {}, signature: ['sig'] },
        confirmed: true,
        disclosureAccepted: true,
        expectedTxId: 'b'.repeat(64),
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not match the reviewed proposal/i);
  });

  it('does not accept private key fields in rescue endpoints', async () => {
    const res = await request(app)
      .post('/api/rescue/preflight')
      .send({ network: 'mainnet', from: FROM, to: TO, asset: 'TRX', amount: '1', privateKey: 'deadbeef' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/never accepted/i);
  });

  it('blocks preflight when source equals destination', async () => {
    const res = await request(app)
      .post('/api/rescue/preflight')
      .send({ network: 'mainnet', from: FROM, to: FROM, asset: 'TRX', amount: '1' });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.blockingReasons.join(' ')).toMatch(/identical/);
  });

  it('builds an unsigned TRX transfer only after preflight and never broadcasts it', async () => {
    const unsigned = {
      txID: 'b'.repeat(64),
      raw_data: { contract: [{ parameter: { value: { amount: 1000000, owner_address: FROM, to_address: TO } }, type: 'TransferContract' }], expiration: Date.now() + 60000 },
      visible: true,
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/wallet/getaccount')) return jsonResponse({ address: FROM, balance: 50_000_000 });
      if (url.endsWith('/wallet/getaccountresource')) return jsonResponse({ freeNetLimit: 600, freeNetUsed: 0, EnergyLimit: 0, EnergyUsed: 0 });
      if (url.endsWith('/wallet/getchainparameters')) return jsonResponse({ chainParameter: [{ key: 'getTransactionFee', value: 1000 }] });
      if (url.endsWith('/wallet/createtransaction')) return jsonResponse(unsigned);
      if (url.includes('/transactions')) return jsonResponse({ success: true, data: [] });
      if (url.endsWith('/wallet/triggerconstantcontract')) return jsonResponse({ result: { result: true }, constant_result: ['0'.repeat(64)] });
      if (url.endsWith('/wallet/broadcasttransaction')) return jsonResponse({ result: true });
      return jsonResponse({}, 404);
    });

    const res = await request(app)
      .post('/api/rescue/prepare')
      .send({ network: 'mainnet', from: FROM, to: TO, asset: 'TRX', amount: '1' });

    expect(res.status).toBe(200);
    expect(res.body.unsignedTransaction.txID).toBe('b'.repeat(64));
    expect(res.body.persistence).toBe('not-persisted');
    expect(res.body.warnings.join(' ')).toMatch(/unsigned/i);
    const calledBroadcast = fetchMock.mock.calls.some(([input]) => String(input).endsWith('/wallet/broadcasttransaction'));
    expect(calledBroadcast).toBe(false);
  });

  it('estimates TRC20 energy via constant call instead of a hardcoded value', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/wallet/getaccount')) return jsonResponse({ address: FROM, balance: 50_000_000 });
      if (url.endsWith('/wallet/getaccountresource')) return jsonResponse({ freeNetLimit: 600, freeNetUsed: 0, EnergyLimit: 1000, EnergyUsed: 0 });
      if (url.endsWith('/wallet/getchainparameters')) return jsonResponse({ chainParameter: [{ key: 'getEnergyFee', value: 420 }] });
      if (url.endsWith('/wallet/triggerconstantcontract')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { function_selector?: string };
        if (body.function_selector === 'decimals()') {
          return jsonResponse({ result: { result: true }, constant_result: [BigInt(6).toString(16).padStart(64, '0')] });
        }
        if (body.function_selector === 'balanceOf(address)') {
          return jsonResponse({ result: { result: true }, constant_result: [BigInt(100_000_000).toString(16).padStart(64, '0')] });
        }
        if (body.function_selector === 'name()' || body.function_selector === 'symbol()') {
          const text = body.function_selector === 'name()' ? 'Tether USD' : 'USDT';
          const hex = Buffer.from(text, 'utf8').toString('hex');
          const len = Buffer.byteLength(text).toString(16).padStart(64, '0');
          const offset = (32).toString(16).padStart(64, '0');
          return jsonResponse({ result: { result: true }, constant_result: [offset + len + hex.padEnd(64, '0')] });
        }
        // Transfer estimate for the exact parameters.
        return jsonResponse({ result: { result: true }, constant_result: ['0'.repeat(64)], energy_used: 64285, energy_penalty: 0 });
      }
      if (url.includes('/transactions')) return jsonResponse({ success: true, data: [] });
      return jsonResponse({}, 404);
    });
    const res = await request(app)
      .post('/api/rescue/estimate')
      .send({ network: 'mainnet', from: FROM, to: TO, asset: 'USDT', amount: '1' });
    expect(res.status).toBe(200);
    expect(res.body.estimatedEnergy).toBe(64285);
    expect(res.body.notes.join(' ')).toMatch(/triggerconstantcontract simulation/i);
    const calledEstimate = fetchMock.mock.calls.some(([input]) => String(input).endsWith('/wallet/triggerconstantcontract'));
    expect(calledEstimate).toBe(true);
  });

  it('monitor does not interpret missing transactions as failed', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => jsonResponse({}));
    const res = await request(app).get(`/api/rescue/transaction/${'c'.repeat(64)}?network=mainnet`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('not-found');
    expect(res.body.warnings.join(' ')).toMatch(/not proof/i);
  });

  it('monitor rejects malformed tx hashes', async () => {
    const res = await request(app).get('/api/rescue/transaction/not-a-hash?network=mainnet');
    expect(res.status).toBe(400);
  });

  it('audit log strips sensitive field names', () => {
    const entry = appendAudit({
      action: 'test.action',
      sourceAddress: FROM,
      details: { privateKey: 'secret', seedPhrase: 'words', signature: 'sig', normalField: 'keep-me' },
    });
    expect(entry.details).not.toHaveProperty('privateKey');
    expect(entry.details).not.toHaveProperty('seedPhrase');
    expect(entry.details).not.toHaveProperty('signature');
    expect(entry.details).toHaveProperty('normalField', 'keep-me');

    const repo = getRepository() as MemoryRepo;
    const stored = JSON.parse(repo.audits[0].details_json);
    expect(stored).not.toHaveProperty('privateKey');
    expect(stored).toHaveProperty('normalField', 'keep-me');
  });

  it('audit download is available and contains no signing material fields', async () => {
    appendAudit({ action: 'test', sourceAddress: FROM, details: { safe: true } });
    const res = await request(app).get('/api/rescue/audit/download');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    expect(res.text).not.toMatch(/privateKey|seedPhrase|mnemonic/);
  });
});