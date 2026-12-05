import type { Href } from 'expo-router';

let pendingReturnTo: string | null = null;

export function normalizeAuthReturnTo(value: string | null | undefined): string | null {
  const path = value?.trim();
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  return path;
}

export function rememberAuthReturnTo(value: string | null | undefined): void {
  const path = normalizeAuthReturnTo(value);
  if (path) pendingReturnTo = path;
}

export function takeAuthReturnTo(fallback: Href = '/'): Href {
  const destination = pendingReturnTo ?? fallback;
  pendingReturnTo = null;
  return destination as Href;
}

export function clearAuthReturnTo(): void {
  pendingReturnTo = null;
}
