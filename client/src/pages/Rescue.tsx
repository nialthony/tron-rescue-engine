import { useEffect, useMemo, useState } from 'react';
import { useScan } from '../context/ScanContext';
import { api, isValidTronAddress } from '../lib/api';
import type { MonitorResult, PreflightResult, PreparedProposal } from '../lib/types';
import { Badge, Card, DangerBanner, ErrorBanner, JsonViewer, SectionTitle, Spinner, SuccessBanner, WarningBanner } from '../components/ui';
import { formatDate, formatNumber, shortAddress } from '../lib/format';

type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export default function Rescue() {
  const { scan, address, network, setNetwork } = useScan();
  const [step, setStep] = useState<Step>(1);
  const [from, setFrom] = useState(address || scan?.address || '');
  const [to, setTo] = useState('');
  const [asset, setAsset] = useState<'TRX' | 'USDT'>('TRX');
  const [amount, setAmount] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [delegateAmount, setDelegateAmount] = useState('');
  const [lockDelegation, setLockDelegation] = useState(false);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [proposal, setProposal] = useState<PreparedProposal | null>(null);
  const [signedJson, setSignedJson] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [disclosure, setDisclosure] = useState(false);
  const [monitor, setMonitor] = useState<MonitorResult | null>(null);
  const [txid, setTxid] = useState('');
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<{ warning: string; disclaimer: string } | null>(null);

  useEffect(() => {
    api.rescueWarnings().then(setWarnings).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (scan?.address && !from) setFrom(scan.address);
  }, [scan, from]);

  const validParties = isValidTronAddress(from) && isValidTronAddress(to) && from !== to;
  const amountValid = /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0;

  const payload = useMemo(() => ({ network, from, to, asset, amount }), [network, from, to, asset, amount]);

  async function runPreflight() {
    setLoading('preflight');
    setError(null);
    setNotice(null);
    try {
      const result = await api.preflight(payload);
      setPreflight(result);
      setStep(6);
      if (!result.ok) setError(`Preflight blocked preparation: ${result.blockingReasons.join(' ')}`);
      else setNotice('Preflight checks passed. Review the result and continue to build the unsigned transaction.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preflight failed');
    } finally {
      setLoading(null);
    }
  }

  async function prepare() {
    setLoading('prepare');
    setError(null);
    setNotice(null);
    try {
      const result = await api.prepare(payload);
      setProposal(result);
      setStep(7);
      setNotice('Unsigned transaction proposal created. It has not been signed or broadcast.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preparation failed');
    } finally {
      setLoading(null);
    }
  }

  async function prepareDelegation() {
    setLoading('delegation');
    setError(null);
    try {
      const result = await api.prepareDelegation({
        network,
        sponsorAddress: sponsor,
        receiverAddress: from,
        amountTrx: delegateAmount,
        resource: 'ENERGY',
        lock: lockDelegation,
      });
      setNotice(`Unsigned delegation proposal ${result.proposalId} created. Review it in your external wallet. No delegation was broadcast.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delegation preparation failed');
    } finally {
      setLoading(null);
    }
  }

  async function submit() {
    if (!proposal) return;
    setLoading('submit');
    setError(null);
    setNotice(null);
    try {
      let signed: Record<string, unknown>;
      try {
        signed = JSON.parse(signedJson);
      } catch {
        throw new Error('Signed transaction must be valid JSON exported from your external wallet.');
      }
      const expectedTxId = (proposal.unsignedTransaction as { txID?: string }).txID;
      if (!expectedTxId) {
        throw new Error('The reviewed proposal has no txID. Rebuild the proposal before submission.');
      }
      const result = await api.submit({
        network,
        proposalId: proposal.proposalId,
        signedTransaction: signed,
        confirmed,
        disclosureAccepted: disclosure,
        expectedTxId,
      });
      const resultObj = result.result as { txid?: string; txID?: string };
      const id = resultObj?.txid ?? resultObj?.txID ?? '';
      setTxid(id);
      setStep(8);
      setNotice('Signed transaction submitted to the configured TRON node. Monitor the transaction hash below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setLoading(null);
    }
  }

  async function checkMonitor() {
    if (!txid) return;
    setLoading('monitor');
    setError(null);
    try {
      const result = await api.monitor({ network, txid, proposalId: proposal?.proposalId });
      setMonitor(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monitoring failed');
    } finally {
      setLoading(null);
    }
  }

  const steps = [
    { n: 1, label: 'Source' },
    { n: 2, label: 'Destination' },
    { n: 3, label: 'Asset' },
    { n: 4, label: 'Estimate' },
    { n: 5, label: 'Sponsorship' },
    { n: 6, label: 'Preflight' },
    { n: 7, label: 'Sign & Submit' },
    { n: 8, label: 'Monitor' },
  ];

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 2 · Non-Custodial"
        title="Rescue Workflow"
        subtitle="Prepare an unsigned recovery transaction, sign it externally, and submit it only through an explicit final action. The application never accepts private keys and never auto-broadcasts."
      />

      <div className="mb-5">
        <DangerBanner>
          <strong>Compromised-wallet warning.</strong> {warnings?.warning ?? 'If another person has access to the same private key, they may submit competing transactions. Resource sponsorship and transaction preparation do not guarantee asset recovery.'}
        </DangerBanner>
      </div>

      <Card className="card-pad mb-5">
        <div className="flex flex-wrap gap-2">
          {steps.map((s) => (
            <button
              key={s.n}
              onClick={() => setStep(s.n as Step)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                step === s.n ? 'border-cyber-cyan/60 bg-cyber-cyan/10 text-cyber-cyan' : step > s.n ? 'border-emerald-400/30 bg-emerald-400/5 text-emerald-200' : 'border-ink-600 bg-ink-900/60 text-slate-400'
              }`}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink-800 text-[10px]">{s.n}</span>
              {s.label}
            </button>
          ))}
        </div>
      </Card>

      {error && <div className="mb-5"><ErrorBanner message={error} /></div>}
      {notice && <div className="mb-5"><SuccessBanner>{notice}</SuccessBanner></div>}

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {step === 1 && (
            <Card className="card-pad">
              <StepTitle n={1} title="Select Source Wallet" description="A fresh scan is required before transaction preparation. Use the wallet you believe is compromised." />
              <div className="grid gap-4">
                <Field label="Source wallet address">
                  <input className="input font-mono" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="T…" />
                  {from && !isValidTronAddress(from) && <p className="mt-1 text-xs text-rose-300">Invalid TRON address.</p>}
                </Field>
                <Field label="Network">
                  <select className="input" value={network} onChange={(e) => setNetwork(e.target.value as typeof network)}>
                    <option value="mainnet">Mainnet</option>
                    <option value="nile">Nile Testnet</option>
                    <option value="shasta">Shasta Testnet</option>
                  </select>
                </Field>
                {scan && (
                  <div className="rounded-xl border border-ink-700 bg-ink-900/60 p-3 text-sm text-slate-300">
                    Loaded scan: <span className="font-mono">{shortAddress(scan.address)}</span> · risk {scan.risk?.score ?? '—'}/100 · {scan.transactions.filter((t) => t.direction === 'outgoing').length} outgoing in window
                  </div>
                )}
                <div className="flex gap-2">
                  <button className="btn-primary" onClick={() => setStep(2)} disabled={!isValidTronAddress(from)}>Continue</button>
                  <a href="#/scanner" className="btn-ghost">Run new scan</a>
                </div>
              </div>
            </Card>
          )}

          {step === 2 && (
            <Card className="card-pad">
              <StepTitle n={2} title="Select Destination Wallet" description="Use a new, independently controlled wallet. The application does not infer ownership of the destination." />
              <div className="grid gap-4">
                <Field label="Destination address">
                  <input className="input font-mono" value={to} onChange={(e) => setTo(e.target.value)} placeholder="T…" />
                  {to && !isValidTronAddress(to) && <p className="mt-1 text-xs text-rose-300">Invalid TRON address.</p>}
                  {to && from === to && <p className="mt-1 text-xs text-rose-300">Destination must not equal source.</p>}
                </Field>
                <WarningBanner>
                  Verify the destination carefully. A transaction sent to the wrong address cannot be reversed. The application does not claim that you own the destination.
                </WarningBanner>
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setStep(1)}>Back</button>
                  <button className="btn-primary" onClick={() => setStep(3)} disabled={!validParties}>Confirm destination</button>
                </div>
              </div>
            </Card>
          )}

          {step === 3 && (
            <Card className="card-pad">
              <StepTitle n={3} title="Select Asset and Amount" description="TRX and official USDT TRC20 are supported. USDT is only configured on Mainnet with the verified contract address." />
              <div className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['TRX', 'USDT'] as const).map((a) => (
                    <button key={a} onClick={() => setAsset(a)} className={`rounded-xl border p-4 text-left ${asset === a ? 'border-cyber-cyan/60 bg-cyber-cyan/10' : 'border-ink-600 bg-ink-900/60'}`}>
                      <div className="font-semibold text-slate-100">{a}</div>
                      <div className="mt-1 text-xs text-slate-400">{a === 'TRX' ? 'Native TRON asset' : 'Official TRC20 contract on Mainnet only'}</div>
                    </button>
                  ))}
                </div>
                <Field label={`Amount (${asset})`}>
                  <input className="input font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" inputMode="decimal" />
                </Field>
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setStep(2)}>Back</button>
                  <button className="btn-primary" onClick={() => setStep(4)} disabled={!amountValid}>Continue</button>
                </div>
              </div>
            </Card>
          )}

          {step === 4 && (
            <Card className="card-pad">
              <StepTitle n={4} title="Resource Estimation" description="USDT Energy is estimated with a live constant-call simulation for the exact transfer parameters — not a fixed hardcoded value." />
              <div className="grid gap-4">
                <div className="rounded-xl border border-ink-700 bg-ink-900/60 p-4 text-sm text-slate-300">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Summary label="From" value={shortAddress(from)} />
                    <Summary label="To" value={shortAddress(to)} />
                    <Summary label="Asset" value={asset} />
                    <Summary label="Amount" value={amount} />
                    <Summary label="Estimated Energy" value={preflight?.estimatedEnergy ?? 'Run preflight'} />
                    <Summary label="Estimated Bandwidth" value={preflight?.estimatedBandwidth ?? 'Run preflight'} />
                    <Summary label="Potential burn" value={preflight?.estimatedTrxBurnSun ? `${Number(preflight.estimatedTrxBurnSun) / 1e6} TRX` : '—'} />
                    <Summary label="Simulation" value={preflight?.simulated ? 'Constant call succeeded' : 'Not yet run'} />
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  Network conditions, contract execution, account state, and resource prices can change. Estimates never guarantee inclusion or success.
                </p>
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setStep(3)}>Back</button>
                  <button className="btn-primary" onClick={() => setStep(5)}>Continue</button>
                </div>
              </div>
            </Card>
          )}

          {step === 5 && (
            <Card className="card-pad">
              <StepTitle n={5} title="Optional Energy Sponsorship" description="Prepare an unsigned DelegateResource proposal from an independently controlled sponsor. Delegation is never automatic." />
              <div className="grid gap-4">
                <Field label="Sponsoring wallet address">
                  <input className="input font-mono" value={sponsor} onChange={(e) => setSponsor(e.target.value)} placeholder="T…" />
                </Field>
                <Field label="TRX amount to delegate for Energy">
                  <input className="input font-mono" value={delegateAmount} onChange={(e) => setDelegateAmount(e.target.value)} placeholder="0.0" inputMode="decimal" />
                </Field>
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" checked={lockDelegation} onChange={(e) => setLockDelegation(e.target.checked)} />
                  Lock delegation (protocol lock period applies; review carefully)
                </label>
                <WarningBanner>
                  Energy delegation does not guarantee rescue success. A compromised private key may allow an attacker to submit another transaction. If the sponsor wallet is not independently controlled, do not proceed.
                </WarningBanner>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-ghost" onClick={() => setStep(4)}>Back</button>
                  <button className="btn-ghost" onClick={prepareDelegation} disabled={loading === 'delegation' || !isValidTronAddress(sponsor) || !delegateAmount}>
                    {loading === 'delegation' ? <Spinner label="Preparing…" /> : 'Prepare unsigned delegation'}
                  </button>
                  <button className="btn-primary" onClick={() => setStep(6)}>Skip / Continue</button>
                </div>
              </div>
            </Card>
          )}

          {step === 6 && (
            <Card className="card-pad">
              <StepTitle n={6} title="Transaction Preflight" description="Validates source, destination, network, asset, balance, permissions, recent activity, and available simulation. Unverified requirements block preparation." />
              <div className="grid gap-4">
                <button className="btn-primary w-fit" onClick={runPreflight} disabled={loading === 'preflight'}>
                  {loading === 'preflight' ? <Spinner label="Running preflight…" /> : 'Run Preflight Checks'}
                </button>
                {preflight && (
                  <div className="space-y-2">
                    {preflight.checks.map((check) => (
                      <div key={check.id} className="flex items-start gap-3 rounded-xl border border-ink-700 bg-ink-900/60 p-3">
                        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          check.status === 'pass' ? 'bg-emerald-400/20 text-emerald-300' : check.status === 'warn' ? 'bg-amber-400/20 text-amber-300' : check.status === 'fail' ? 'bg-rose-400/20 text-rose-300' : 'bg-slate-500/20 text-slate-300'
                        }`}>{check.status === 'pass' ? '✓' : check.status === 'warn' ? '!' : check.status === 'fail' ? '×' : '?'}</span>
                        <div>
                          <div className="text-sm font-semibold text-slate-100">{check.label}</div>
                          <div className="text-xs leading-relaxed text-slate-400">{check.detail}</div>
                        </div>
                      </div>
                    ))}
                    {preflight.permissionSummary.length > 0 && (
                      <div className="rounded-xl border border-ink-700 bg-ink-900/60 p-3">
                        <div className="label mb-1.5">Permission summary</div>
                        <ul className="space-y-1 text-xs text-slate-400">{preflight.permissionSummary.map((p) => <li key={p}>• {p}</li>)}</ul>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setStep(5)}>Back</button>
                  <button className="btn-primary" onClick={prepare} disabled={!preflight?.ok || loading === 'prepare'}>
                    {loading === 'prepare' ? <Spinner label="Building…" /> : 'Build Unsigned Transaction'}
                  </button>
                </div>
              </div>
            </Card>
          )}

          {step === 7 && (
            <Card className="card-pad">
              <StepTitle n={7} title="External Signing & Explicit Submission" description="Review the complete unsigned transaction. Sign only in an external wallet you control. Submission is a separate action with its own confirmation." />
              {!proposal ? (
                <WarningBanner>No proposal has been built yet. Complete preflight first.</WarningBanner>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
                    <div className="label mb-2">Unsigned proposal</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Summary label="Proposal ID" value={proposal.proposalId} />
                      <Summary label="Network" value={proposal.network} />
                      <Summary label="From" value={shortAddress(proposal.from)} />
                      <Summary label="To" value={shortAddress(proposal.to)} />
                      <Summary label="Asset" value={proposal.asset} />
                      <Summary label="Amount" value={`${proposal.amount} ${proposal.asset}`} />
                      <Summary label="Contract" value={proposal.contractAddress ?? 'Native TRX'} />
                      <Summary label="Expiration" value={formatDate(proposal.expiration)} />
                      <Summary label="Energy estimate" value={proposal.estimatedEnergy ?? '—'} />
                      <Summary label="Bandwidth estimate" value={proposal.estimatedBandwidth ?? '—'} />
                    </div>
                  </div>
                  <div>
                    <div className="label mb-2">Complete unsigned transaction (inspect every field)</div>
                    <JsonViewer value={proposal.unsignedTransaction} />
                  </div>
                  <WarningBanner>
                    The application will not sign for you. Export this unsigned transaction to a supported external wallet, verify every field there, sign it, then paste the signed transaction JSON below. Never paste a private key or seed phrase.
                  </WarningBanner>
                  <Field label="Signed transaction JSON (from external wallet)">
                    <textarea className="input min-h-[140px] font-mono text-xs" value={signedJson} onChange={(e) => setSignedJson(e.target.value)} placeholder='{"txID":"…","raw_data":{…},"signature":["…"]}' />
                  </Field>
                  <label className="flex items-start gap-2 text-sm text-slate-300">
                    <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                    I have reviewed the exact transaction details, destination, amount, network, and fees, and I authorize this submission.
                  </label>
                  <label className="flex items-start gap-2 text-sm text-slate-300">
                    <input type="checkbox" className="mt-1" checked={disclosure} onChange={(e) => setDisclosure(e.target.checked)} />
                    I understand the signed transaction will be sent to the configured TRON node, and that submission cannot guarantee rescue success or transaction ordering.
                  </label>
                  <div className="flex gap-2">
                    <button className="btn-ghost" onClick={() => setStep(6)}>Back</button>
                    <button className="btn-danger" onClick={submit} disabled={!signedJson || !confirmed || !disclosure || loading === 'submit'}>
                      {loading === 'submit' ? <Spinner label="Submitting…" /> : 'Submit Signed Transaction'}
                    </button>
                  </div>
                </div>
              )}
            </Card>
          )}

          {step === 8 && (
            <Card className="card-pad">
              <StepTitle n={8} title="Transaction Monitoring" description="Track pending, confirmed, failed, or not-found states. An API timeout is not proof of failure." />
              <div className="grid gap-4">
                <Field label="Transaction hash">
                  <input className="input font-mono" value={txid} onChange={(e) => setTxid(e.target.value)} placeholder="64 hexadecimal characters" />
                </Field>
                <button className="btn-primary w-fit" onClick={checkMonitor} disabled={!txid || loading === 'monitor'}>
                  {loading === 'monitor' ? <Spinner label="Checking…" /> : 'Check Status'}
                </button>
                {monitor && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={monitor.status === 'confirmed' ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : monitor.status === 'failed' ? 'border-rose-400/30 bg-rose-400/10 text-rose-200' : 'border-amber-400/30 bg-amber-400/10 text-amber-200'}>{monitor.status}</Badge>
                      <span className="font-mono text-xs text-slate-400">{monitor.txid}</span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Summary label="Block" value={monitor.blockNumber ?? 'Pending'} />
                      <Summary label="Fee" value={monitor.actualFeeSun !== null ? `${monitor.actualFeeSun} SUN` : '—'} />
                      <Summary label="Energy used" value={monitor.energyUsed ?? '—'} />
                      <Summary label="Bandwidth used" value={monitor.bandwidthUsed ?? '—'} />
                    </div>
                    <p className="text-xs text-slate-400">{monitor.confirmationsNote}</p>
                    <ul className="space-y-1 text-xs text-slate-500">{monitor.warnings.map((w) => <li key={w}>• {w}</li>)}</ul>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card className="card-pad">
            <div className="label mb-3">Security principles</div>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
              <li>• No private-key or seed-phrase input exists anywhere.</li>
              <li>• Unsigned proposals are built by the backend and signed externally.</li>
              <li>• Submission requires two explicit confirmations.</li>
              <li>• No automatic retries, race bot, or repeated transfers.</li>
              <li>• Signed payloads are not retained after the submission response.</li>
              <li>• Audit logs record metadata only and strip sensitive field names.</li>
            </ul>
          </Card>
          <Card className="card-pad">
            <div className="label mb-2">Current selection</div>
            <div className="space-y-1.5 text-xs text-slate-400">
              <div>Network: <span className="text-slate-200">{network}</span></div>
              <div>From: <span className="font-mono text-slate-200">{shortAddress(from)}</span></div>
              <div>To: <span className="font-mono text-slate-200">{shortAddress(to)}</span></div>
              <div>Asset: <span className="text-slate-200">{asset} {amount || '—'}</span></div>
              <div>Preflight: <span className={preflight?.ok ? 'text-emerald-300' : 'text-slate-200'}>{preflight ? (preflight.ok ? 'passed' : 'blocked') : 'not run'}</span></div>
              <div>Proposal: <span className="font-mono text-slate-200">{proposal ? shortAddress(proposal.proposalId, 8, 6) : 'none'}</span></div>
            </div>
          </Card>
          {warnings && <WarningBanner>{warnings.disclaimer}</WarningBanner>}
        </div>
      </div>
    </div>
  );
}

function StepTitle({ n, title, description }: { n: number; title: string; description: string }) {
  return (
    <div className="mb-5">
      <div className="label text-cyber-cyan">Step {n}</div>
      <h2 className="mt-1 text-xl font-semibold text-slate-50">{title}</h2>
      <p className="mt-1 text-sm text-slate-400">{description}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className="label mb-1.5 block">{label}</label>{children}</div>;
}

function Summary({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-ink-700/50 py-1.5 text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-mono text-slate-200">{value}</span>
    </div>
  );
}