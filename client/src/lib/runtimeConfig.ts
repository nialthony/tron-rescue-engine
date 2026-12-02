/**
 * Runtime API endpoint configuration.
 *
 * Build-time `VITE_API_BASE` is the default. Users can override it at runtime
 * from Settings, which is stored only in their browser localStorage. This lets
 * a static GitHub Pages frontend connect to a backend without a rebuild.
 */

const STORAGE_KEY = 'tron-rescue.api-base';
const BUILD_TIME_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '');
const BUILD_TIME_STATIC_DEMO = (import.meta.env.VITE_STATIC_DEMO as string | undefined) === 'true';

function normalize(url: string): string {
  return url.trim().replace(/\/$/, '');
}

function readStored(): string {
  try {
    return normalize(localStorage.getItem(STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

export function getApiBase(): string {
  return readStored() || BUILD_TIME_BASE;
}

export function getApiBaseSource(): 'runtime' | 'build' | 'none' {
  if (readStored()) return 'runtime';
  if (BUILD_TIME_BASE) return 'build';
  return 'none';
}

export function setApiBase(url: string): void {
  const normalized = normalize(url);
  if (!normalized) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error('API URL must start with https:// (or http:// for localhost development).');
  }
  localStorage.setItem(STORAGE_KEY, normalized);
}

export function clearApiBase(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Static demo only when no runtime or build-time backend is configured. */
export function isStaticDemoOnly(): boolean {
  return BUILD_TIME_STATIC_DEMO && !getApiBase();
}

export const STATIC_DEMO_BUILD = BUILD_TIME_STATIC_DEMO;
