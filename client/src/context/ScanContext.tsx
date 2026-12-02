import { createContext, useContext, useMemo, useState, ReactNode } from 'react';
import type { NetworkId, ScanResult } from '../lib/types';

interface ScanState {
  scan: ScanResult | null;
  setScan: (scan: ScanResult | null) => void;
  network: NetworkId;
  setNetwork: (network: NetworkId) => void;
  address: string;
  setAddress: (address: string) => void;
  demoMode: boolean;
  setDemoMode: (demo: boolean) => void;
  lastScanWasDemo: boolean;
}

const ScanContext = createContext<ScanState | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [network, setNetwork] = useState<NetworkId>('mainnet');
  const [address, setAddress] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const [lastScanWasDemo, setLastScanWasDemo] = useState(false);

  const value = useMemo<ScanState>(
    () => ({
      scan,
      setScan: (next) => {
        setScan(next);
        setLastScanWasDemo(Boolean(next && next.scanId.startsWith('demo-')));
      },
      network,
      setNetwork,
      address,
      setAddress,
      demoMode,
      setDemoMode,
      lastScanWasDemo,
    }),
    [scan, network, address, demoMode, lastScanWasDemo]
  );

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

export function useScan(): ScanState {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error('useScan must be used inside ScanProvider');
  return ctx;
}

export { DEMO_ADDRESS } from './demoConstants';