import { Router } from 'express';
import { z } from 'zod';
import { getNetwork, NETWORKS } from '../config/index.js';
import { isValidTronAddress, isValidTronAddressStrict } from '../utils/tronAddress.js';
import { scanWallet, getScanSummary } from '../services/scanService.js';
import { getWalletOverview, getBalances } from '../services/walletService.js';
import { fetchTransactions, applyTransactionFilters } from '../services/transactionService.js';
import { inspectPermissions } from '../services/permissionService.js';
import { analyzeResources } from '../services/resourceService.js';
import { detectSweeperActivity } from '../services/sweeperService.js';
import { loadRiskRules, assessRisk } from '../services/riskService.js';
import { persistScan, loadScan, reportToCsv, reportToHtml, reportToJson } from '../services/reportService.js';
import {
  estimateRescue,
  preflightRescue,
  prepareRescueTransaction,
  prepareEnergyDelegation,
  submitSignedTransaction,
  monitorTransaction,
  listAudit,
  RESCUE_WARNING,
  RESCUE_DISCLAIMER,
  validateRescueParties,
} from '../services/rescueService.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { getDemoScan, getDemoSummary } from '../demo/index.js';

const networkSchema = z.enum(['mainnet', 'nile', 'shasta']);
const addressSchema = z
  .string()
  .trim()
  .refine((v) => isValidTronAddressStrict(v), 'Invalid TRON Base58Check address');

const scanBodySchema = z.object({
  address: addressSchema,
  network: networkSchema.default('mainnet'),
  historyLimit: z.number().int().min(20).max(200).optional(),
  persist: z.boolean().optional(),
});

const rescueBodySchema = z.object({
  network: networkSchema.default('mainnet'),
  from: addressSchema,
  to: addressSchema,
  asset: z.enum(['TRX', 'USDT']),
  amount: z.string().trim().regex(/^\d+(\.\d+)?$/, 'Amount must be a positive decimal string'),
  sponsorAddress: addressSchema.optional(),
  energyToDelegate: z.number().int().positive().optional(),
});

const historyQuerySchema = z.object({
  network: networkSchema.default('mainnet'),
  limit: z.coerce.number().int().min(20).max(200).default(200),
  direction: z.enum(['incoming', 'outgoing']).optional(),
  asset: z.string().optional(),
  status: z.enum(['success', 'failed']).optional(),
  from: z.coerce.number().optional(),
  to: z.coerce.number().optional(),
});

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'TRON Rescue Engine',
    phase1: 'read-only',
    phase2: 'non-custodial unsigned proposals only',
    networks: Object.values(NETWORKS).map((n) => ({ id: n.id, label: n.label, usdtConfigured: Boolean(n.usdtContract) })),
    time: new Date().toISOString(),
    privateKeyHandling: 'never requested, never stored',
  });
});

apiRouter.get('/networks', (_req, res) => {
  res.json({
    networks: Object.values(NETWORKS).map((n) => ({
      id: n.id,
      label: n.label,
      fullHost: n.fullHost,
      usdtContract: n.usdtContract,
      explorerBase: n.explorerBase,
    })),
  });
});

apiRouter.post('/wallet/scan', validateBody(scanBodySchema), async (req, res, next) => {
  try {
    const { address, network, historyLimit, persist } = req.body as z.infer<typeof scanBodySchema>;
    const scan = await scanWallet({ address, network, historyLimit, persist });
    if (persist !== false) persistScan(scan);
    res.json(scan);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/scan/demo', (req, res, next) => {
  try {
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const scan = getDemoScan(network);
    res.json(scan);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/overview', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const overview = await getWalletOverview(address, network);
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/balances', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const balances = await getBalances(address, network);
    res.json(balances);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/transactions', validateQuery(historyQuerySchema), async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const query = req.query as unknown as z.infer<typeof historyQuerySchema>;
    const history = await fetchTransactions(address, query.network, query.limit);
    const filtered = applyTransactionFilters(history.transactions, {
      direction: query.direction,
      asset: query.asset,
      status: query.status,
      from: query.from,
      to: query.to,
    });
    res.json({
      address,
      network: query.network,
      count: filtered.length,
      totalRetrieved: history.transactions.length,
      transactions: filtered,
      sources: { trx: history.trxMeta, trc20: history.trc20Meta },
      errors: history.errors,
      note: 'Transactions are from the indexer and may lag behind the chain tip.',
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/trc20', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const history = await fetchTransactions(address, network, 200);
    const trc20 = history.transactions.filter((t) => t.asset !== 'TRX');
    res.json({ address, network, count: trc20.length, transactions: trc20, sources: history.trc20Meta, errors: history.errors });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/permissions', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const permissions = await inspectPermissions(address, network, []);
    res.json(permissions);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/resources', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const resources = await analyzeResources(address, network);
    res.json(resources);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/risk', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const history = await fetchTransactions(address, network, 200);
    const permissions = await inspectPermissions(address, network, []);
    const balances = await getBalances(address, network);
    const sweeper = detectSweeperActivity(history.transactions, balances.trxTrx);
    const risk = assessRisk({ transactions: history.transactions, sweeper, permissions });
    res.json({ address, network, risk, sweeper, errors: history.errors });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/wallet/:address/sweeper', async (req, res, next) => {
  try {
    const address = addressSchema.parse(req.params.address);
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const history = await fetchTransactions(address, network, 200);
    const balances = await getBalances(address, network);
    const report = detectSweeperActivity(history.transactions, balances.trxTrx);
    res.json({ address, network, report, errors: history.errors });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/reports/:reportId', (req, res, next) => {
  try {
    const scan = loadScan(req.params.reportId);
    if (!scan) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    const format = String(req.query.format ?? 'json').toLowerCase();
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tron-rescue-${scan.scanId}.csv"`);
      res.send(reportToCsv(scan));
      return;
    }
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tron-rescue-${scan.scanId}.html"`);
      res.send(reportToHtml(scan));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tron-rescue-${scan.scanId}.json"`);
    res.send(reportToJson(scan));
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Phase 2 — separate, non-custodial rescue module.
// ---------------------------------------------------------------------------

apiRouter.get('/rescue/warnings', (_req, res) => {
  res.json({ warning: RESCUE_WARNING, disclaimer: RESCUE_DISCLAIMER, privateKeyInput: false, automaticBroadcast: false });
});

apiRouter.post('/rescue/estimate', validateBody(rescueBodySchema), async (req, res, next) => {
  try {
    const estimate = await estimateRescue(req.body);
    res.json({ ...estimate, warnings: [RESCUE_WARNING, RESCUE_DISCLAIMER] });
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/rescue/preflight', validateBody(rescueBodySchema), async (req, res, next) => {
  try {
    const result = await preflightRescue(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/rescue/prepare', validateBody(rescueBodySchema), async (req, res, next) => {
  try {
    const proposal = await prepareRescueTransaction(req.body);
    res.json(proposal);
  } catch (err) {
    next(err);
  }
});

const delegationSchema = z.object({
  network: networkSchema.default('mainnet'),
  sponsorAddress: addressSchema,
  receiverAddress: addressSchema,
  amountTrx: z.string().trim().regex(/^\d+(\.\d+)?$/),
  resource: z.enum(['ENERGY', 'BANDWIDTH']),
  lock: z.boolean().default(false),
});

apiRouter.post('/rescue/energy-delegation/prepare', validateBody(delegationSchema), async (req, res, next) => {
  try {
    const proposal = await prepareEnergyDelegation(req.body);
    res.json(proposal);
  } catch (err) {
    next(err);
  }
});

const signingRequestSchema = z.object({
  network: networkSchema.default('mainnet'),
  proposalId: z.string().uuid(),
  unsignedTransaction: z.record(z.unknown()),
  signerAddress: addressSchema,
});

apiRouter.post('/rescue/signing-request', validateBody(signingRequestSchema), (req, res) => {
  const body = req.body as z.infer<typeof signingRequestSchema>;
  // No signing material is accepted. This endpoint returns instructions and
  // an audit id for the external-wallet signing step.
  res.json({
    proposalId: body.proposalId,
    status: 'awaiting-external-signature',
    signerAddress: body.signerAddress,
    network: body.network,
    unsignedTransaction: body.unsignedTransaction,
    instructions: [
      'Open the external wallet that controls the source address.',
      'Import or review the unsigned transaction using a supported wallet interface.',
      'Verify source, destination, amount, contract, network, and fee limit inside the wallet.',
      'Sign only if every field is correct. The application never receives your private key or seed phrase.',
      'Return the signed transaction for the separate explicit submission step.',
    ],
    warnings: [RESCUE_WARNING],
  });
});

const submitSchema = z.object({
  network: networkSchema.default('mainnet'),
  proposalId: z.string().uuid().optional(),
  signedTransaction: z.record(z.unknown()),
  confirmed: z.boolean(),
  disclosureAccepted: z.boolean(),
  expectedTxId: z.string().regex(/^[0-9a-fA-F]{64}$/, 'Reviewed proposal txID must be 64 hexadecimal characters'),
});

apiRouter.post('/rescue/submit', validateBody(submitSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof submitSchema>;
    const result = await submitSignedTransaction(body);
    res.json({ submitted: true, result, warning: 'Submission is final from the application perspective. Monitor the transaction hash; an API response does not guarantee inclusion.' });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/rescue/transaction/:txid', async (req, res, next) => {
  try {
    const network = networkSchema.catch('mainnet').parse(req.query.network);
    const result = await monitorTransaction(network, req.params.txid, typeof req.query.proposalId === 'string' ? req.query.proposalId : undefined);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const monitorSchema = z.object({
  network: networkSchema.default('mainnet'),
  txid: z.string().regex(/^[0-9a-fA-F]{64}$/, 'Transaction hash must be 64 hexadecimal characters'),
  proposalId: z.string().uuid().optional(),
});

apiRouter.post('/rescue/monitor', validateBody(monitorSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof monitorSchema>;
    const result = await monitorTransaction(body.network, body.txid, body.proposalId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/rescue/audit', (req, res, next) => {
  try {
    const limit = z.coerce.number().int().min(1).max(1000).default(200).parse(req.query.limit);
    res.json({ entries: listAudit(limit), note: 'Audit entries contain no private keys, seed phrases, or sensitive signing material.' });
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/rescue/audit/download', (req, res, next) => {
  try {
    const entries = listAudit(1000);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tron-rescue-audit.json"');
    res.send(JSON.stringify({ generatedAt: new Date().toISOString(), entries }, null, 2));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/risk/rules', (_req, res) => {
  res.json({ rules: loadRiskRules(), note: 'Risk scoring is configurable via RISK_RULES_PATH or config/risk-rules.json.' });
});

export function rejectSensitiveMaterial(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction): void {
  const serialized = JSON.stringify(req.body ?? {});
  if (/(privatekey|private_key|seedphrase|seed_phrase|mnemonic|recoveryphrase)/i.test(serialized)) {
    res.status(400).json({
      error: 'Private keys and seed phrases are never accepted by this application. Use external wallet signing.',
    });
    return;
  }
  next();
}

export { getDemoSummary, validateRescueParties, getNetwork };