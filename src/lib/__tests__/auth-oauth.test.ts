import { isSessionExpiredError } from '@/lib/auth/errors';
import {
  buildCognitoLogoutUrl,
  encodePendingOAuth,
  parsePendingOAuth,
  readCallbackParams,
} from '@/lib/auth/oauth';

describe('pending social sign-in', () => {
  const record = {
    state: 'state-123',
    codeVerifier: 'verifier-456',
    returnTo: '/checkin/event-1',
  };

  it('round-trips the verifier, state and destination', () => {
    const parsed = parsePendingOAuth(encodePendingOAuth(record));
    expect(parsed).toMatchObject(record);
    expect(parsed?.createdAt).toEqual(expect.any(Number));
  });

  it('treats a record older than the code lifetime as absent', () => {
    const now = Date.now();
    const raw = encodePendingOAuth(record);
    expect(parsePendingOAuth(raw, now + 16 * 60 * 1000)).toBeNull();
  });

  it('rejects malformed or incomplete records', () => {
    expect(parsePendingOAuth(null)).toBeNull();
    expect(parsePendingOAuth('not json')).toBeNull();
    expect(parsePendingOAuth('{}')).toBeNull();
    expect(parsePendingOAuth(JSON.stringify({ state: 'a', codeVerifier: '' }))).toBeNull();
  });

  it('drops a destination that is not an app-internal path', () => {
    const parsed = parsePendingOAuth(
      JSON.stringify({ ...record, returnTo: 'https://example.com', createdAt: Date.now() }),
    );
    expect(parsed?.returnTo).toBeNull();
  });
});

describe('hosted-UI logout URL', () => {
  it('targets Cognito logout with the app return URI', () => {
    const url = buildCognitoLogoutUrl({
      domain: 'https://auth.startlineau.com/',
      clientId: 'client id',
      logoutUri: 'com.startlineau.app://auth/sign-out',
    });
    expect(url).toBe(
      'https://auth.startlineau.com/logout?client_id=client%20id&logout_uri=com.startlineau.app%3A%2F%2Fauth%2Fsign-out',
    );
  });
});

describe('callback parameters', () => {
  it('reads the code and state from a deep link', () => {
    expect(
      readCallbackParams({
        code: ' code-1 ',
        state: 'state-1',
        error: undefined,
        error_description: undefined,
      }),
    ).toEqual({ code: 'code-1', state: 'state-1', error: null, errorDescription: null });
  });

  it('takes the first value when Expo passes a repeated query parameter', () => {
    expect(readCallbackParams({ code: ['first', 'second'] }).code).toBe('first');
  });

  it('surfaces a provider refusal', () => {
    expect(readCallbackParams({ error: 'access_denied' })).toMatchObject({
      code: null,
      error: 'access_denied',
    });
  });
});

describe('session expiry classification', () => {
  it('only signs out for errors that cannot be retried', () => {
    expect(isSessionExpiredError('NotAuthorizedException')).toBe(true);
    expect(isSessionExpiredError('TokenRevokedException')).toBe(true);
    expect(isSessionExpiredError('RefreshTokenReuseException')).toBe(true);
    expect(isSessionExpiredError('NetworkError')).toBe(false);
    expect(isSessionExpiredError(undefined)).toBe(false);
  });
});
