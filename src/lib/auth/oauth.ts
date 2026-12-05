/**
 * Pure helpers for the hosted-UI social sign-in flow.
 *
 * The flow runs in the system browser and returns through
 * `com.startlineau.app://auth/callback`. The app can be killed while the
 * browser is in front, so the verifier and state are kept in secure storage
 * until the callback is exchanged. Nothing in this module imports Amplify, so
 * the rules are covered by the unit tests.
 */

export const PENDING_OAUTH_KEY = 'startline.oauth.pending';

/** Cognito codes are short lived; an older record can never be exchanged. */
const PENDING_MAX_AGE_MS = 15 * 60 * 1000;

export type PendingOAuth = {
  state: string;
  codeVerifier: string;
  returnTo: string | null;
  createdAt: number;
};

export type CallbackParams = {
  code: string | null;
  state: string | null;
  error: string | null;
  errorDescription: string | null;
};

function firstValue(value: string | string[] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed ? trimmed : null;
}

/** Normalises `useLocalSearchParams()` into the fields the callback needs. */
export function readCallbackParams(
  params: Record<string, string | string[] | undefined>,
): CallbackParams {
  return {
    code: firstValue(params.code),
    state: firstValue(params.state),
    error: firstValue(params.error),
    errorDescription: firstValue(params.error_description),
  };
}

export function encodePendingOAuth(record: Omit<PendingOAuth, 'createdAt'>): string {
  return JSON.stringify({ ...record, createdAt: Date.now() } satisfies PendingOAuth);
}

/**
 * Returns the pending record only when it is complete and recent enough to use.
 * A malformed, partial or expired record is treated as absent.
 */
export function parsePendingOAuth(raw: string | null, now: number = Date.now()): PendingOAuth | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  const state = typeof record.state === 'string' ? record.state.trim() : '';
  const codeVerifier = typeof record.codeVerifier === 'string' ? record.codeVerifier.trim() : '';
  const createdAt = typeof record.createdAt === 'number' ? record.createdAt : 0;
  const returnTo =
    typeof record.returnTo === 'string' && record.returnTo.startsWith('/') ? record.returnTo : null;

  if (!state || !codeVerifier || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  if (now - createdAt > PENDING_MAX_AGE_MS) return null;

  return { state, codeVerifier, returnTo, createdAt };
}

/**
 * Cognito's hosted-UI sign-out endpoint. `logoutUri` must be allow-listed in
 * the app client's `logout_urls`, and clears the browser's Cognito session so
 * the next social sign-in asks which account to use.
 */
export function buildCognitoLogoutUrl(input: {
  domain: string;
  clientId: string;
  logoutUri: string;
}): string {
  const domain = input.domain
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return `https://${domain}/logout?client_id=${encodeURIComponent(
    input.clientId,
  )}&logout_uri=${encodeURIComponent(input.logoutUri)}`;
}
