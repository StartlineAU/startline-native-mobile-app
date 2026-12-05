type AuthHeaderProvider = () => Promise<{ accessToken: string; idToken?: string } | null>;
type AuthFailureHandler = () => void | Promise<void>;

let authHeaderProvider: AuthHeaderProvider = async () => null;
let authFailureHandler: AuthFailureHandler | null = null;
let failureInFlight: Promise<void> | null = null;

export function setApiAuthHeaderProvider(provider: AuthHeaderProvider) {
  authHeaderProvider = provider;
}

/**
 * Registered by AuthContext. The session is cleared once even when several
 * requests are rejected in the same burst.
 */
export function setAuthFailureHandler(handler: AuthFailureHandler | null) {
  authFailureHandler = handler;
  failureInFlight = null;
}

export function notifyAuthFailure(): void {
  if (!authFailureHandler || failureInFlight) return;
  failureInFlight = Promise.resolve()
    .then(() => authFailureHandler?.())
    .catch(() => {})
    .finally(() => {
      failureInFlight = null;
    });
}

export async function getApiAuthHeaders(): Promise<Record<string, string>> {
  try {
    const tokens = await authHeaderProvider();
    if (!tokens?.accessToken) return {};
    return {
      Authorization: `Bearer ${tokens.accessToken}`,
      ...(tokens.idToken ? { 'X-Id-Token': tokens.idToken } : {}),
    };
  } catch {
    return {};
  }
}
