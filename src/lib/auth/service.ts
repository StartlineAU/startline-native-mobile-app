import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resetPassword,
  signIn,
  signOut,
  signUp,
  type SignInOutput,
} from 'aws-amplify/auth';
import { decodeJWT } from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { config, cognitoConfigured, socialSignInConfigured } from '@/config/env';
import { apiRequest } from '@/lib/api';
import { setApiAuthHeaderProvider } from '@/lib/auth/api-auth';
import {
  buildCognitoLogoutUrl,
  encodePendingOAuth,
  parsePendingOAuth,
  PENDING_OAUTH_KEY,
} from '@/lib/auth/oauth';
import { normalizeAuthReturnTo } from '@/lib/auth/return-to';
import { secureStorage } from '@/lib/auth/secure-storage';
import type { UserProfile } from '@/types/api';

export type SocialProvider = 'google' | 'apple';

export type ChallengeType =
  | 'totp'
  | 'totp_setup'
  | 'mfa_select'
  | 'new_password'
  | 'email_verification'
  | 'reset_password';

export type SignInResult = {
  done: boolean;
  challenge?: ChallengeType;
  setupUri?: string | null;
};

export type AuthIdentity = {
  userId: string;
  username: string;
  email: string | null;
  name: string | null;
};

let pendingSignUpPassword: string | null = null;
let pendingSignUpProfile: { name: string; dateOfBirth: string } | null = null;
let configured = false;

/**
 * True while `socialSignIn` is waiting on the system browser. The callback
 * screen uses this to leave the exchange to the in-flight Promise instead of
 * redeeming the same single-use code twice.
 */
let activeSocialFlow = false;

export function isSocialFlowActive(): boolean {
  return activeSocialFlow;
}

export function configureAuth() {
  if (configured || !cognitoConfigured) return;
  configured = true;

  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: config.cognitoUserPoolId,
        userPoolClientId: config.cognitoClientId,
        loginWith: { email: true },
      },
    },
  });
  cognitoUserPoolsTokenProvider.setKeyValueStorage(secureStorage);
}

export async function getNativeTokens(): Promise<{ accessToken: string; idToken?: string } | null> {
  configureAuth();
  if (!cognitoConfigured) return null;
  try {
    const session = await fetchAuthSession();
    const accessToken = session.tokens?.accessToken?.toString();
    if (!accessToken) return null;
    return {
      accessToken,
      idToken: session.tokens?.idToken?.toString(),
    };
  } catch {
    return null;
  }
}

export function installApiAuth() {
  configureAuth();
  setApiAuthHeaderProvider(getNativeTokens);
}

function totpSetupUri(details: unknown): string | null {
  if (!details || typeof details !== 'object') return null;
  const fn = (details as Record<string, unknown>).getSetupUri;
  if (typeof fn !== 'function') return null;
  try {
    const uri = (fn as (name: string) => unknown)('Startline');
    return uri && typeof (uri as { toString(): string }).toString === 'function'
      ? (uri as { toString(): string }).toString()
      : null;
  } catch {
    return null;
  }
}

function challengeFromOutput(output: SignInOutput): SignInResult {
  const step = output.nextStep.signInStep;
  if (step === 'DONE') return { done: true };
  if (step === 'CONFIRM_SIGN_UP') return { done: false, challenge: 'email_verification' };
  if (step === 'RESET_PASSWORD') return { done: false, challenge: 'reset_password' };
  if (step === 'CONFIRM_SIGN_IN_WITH_TOTP_CODE') return { done: false, challenge: 'totp' };
  if (step === 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP') {
    return {
      done: false,
      challenge: 'totp_setup',
      setupUri: totpSetupUri(output.nextStep.totpSetupDetails),
    };
  }
  if (step === 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION') {
    return { done: false, challenge: 'mfa_select' };
  }
  if (step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
    return { done: false, challenge: 'new_password' };
  }
  return { done: false, challenge: 'email_verification' };
}

async function resolveSignInUsername(email: string): Promise<string> {
  try {
    const result = await apiRequest<{ username?: string }>('/api/user/signin-username', {
      method: 'POST',
      body: { email },
      auth: 'none',
    });
    return result.username || email;
  } catch {
    return email;
  }
}

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  configureAuth();
  const username = await resolveSignInUsername(email.trim());
  const output = await signIn({ username, password });
  return challengeFromOutput(output);
}

export async function confirmSignInCode(
  challenge: ChallengeType,
  value: string,
): Promise<SignInResult> {
  if (challenge === 'mfa_select') {
    const output = await confirmSignIn({ challengeResponse: value });
    return challengeFromOutput(output);
  }
  const output = await confirmSignIn({ challengeResponse: value });
  return challengeFromOutput(output);
}

export async function signUpWithPassword(input: {
  email: string;
  password: string;
  name: string;
  dateOfBirth: string;
}): Promise<void> {
  configureAuth();
  pendingSignUpPassword = input.password;
  pendingSignUpProfile = { name: input.name, dateOfBirth: input.dateOfBirth };
  await signUp({
    username: input.email.trim(),
    password: input.password,
    options: {
      userAttributes: {
        email: input.email.trim(),
        name: input.name.trim(),
        birthdate: input.dateOfBirth,
      },
    },
  });
}

export async function confirmSignUpEmail(email: string, code: string): Promise<void> {
  configureAuth();
  await confirmSignUp({ username: email.trim(), confirmationCode: code.trim() });
}

export async function signInAfterSignUp(email: string): Promise<SignInResult> {
  if (!pendingSignUpPassword) return { done: false, challenge: 'reset_password' };
  const password = pendingSignUpPassword;
  pendingSignUpPassword = null;
  return signInWithPassword(email, password);
}

/**
 * The Cognito sign-up attributes are not automatically copied onto the Prisma
 * User row. Persist the name and date of birth after the app session exists so
 * a newly verified athlete is not asked for the same details again.
 *
 * Returns false when the copy failed, so the caller can keep the onboarding
 * gate in place instead of silently accepting an incomplete profile.
 */
export async function persistPendingSignUpProfile(): Promise<boolean> {
  if (!pendingSignUpProfile) return true;
  const profile = pendingSignUpProfile;
  try {
    await apiRequest('/api/user/profile', {
      method: 'PUT',
      auth: 'required',
      body: profile,
    });
    pendingSignUpProfile = null;
    return true;
  } catch {
    // Keep the pending profile so the caller can keep requiring onboarding.
    return false;
  }
}

export async function resendSignUpCode(email: string): Promise<void> {
  configureAuth();
  const { resendSignUpCode: resend } = await import('aws-amplify/auth');
  await resend({ username: email.trim() });
}

export async function requestPasswordReset(email: string): Promise<void> {
  configureAuth();
  await resetPassword({ username: email.trim() });
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string,
): Promise<void> {
  configureAuth();
  await confirmResetPassword({
    username: email.trim(),
    confirmationCode: code.trim(),
    newPassword,
  });
}

async function readPendingSocialSignIn() {
  try {
    return parsePendingOAuth(await secureStorage.getItem(PENDING_OAUTH_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingSocialSignIn(): Promise<void> {
  await secureStorage.removeItem(PENDING_OAUTH_KEY).catch(() => {});
}

async function storeSessionTokens(tokens: {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
}): Promise<void> {
  const accessToken = decodeJWT(tokens.accessToken);
  const idToken = tokens.idToken ? decodeJWT(tokens.idToken) : undefined;
  const issuedAt = Number(accessToken.payload.iat ?? 0) * 1000;

  await cognitoUserPoolsTokenProvider.tokenOrchestrator.setTokens({
    tokens: {
      accessToken,
      idToken,
      refreshToken: tokens.refreshToken,
      clockDrift: issuedAt > 0 ? issuedAt - Date.now() : 0,
      username: String(accessToken.payload.username ?? 'username'),
    },
  });
  await cognitoUserPoolsTokenProvider.tokenOrchestrator.setOAuthMetadata({ oauthSignIn: true });
}

async function exchangeSocialCode(code: string, codeVerifier: string): Promise<void> {
  const tokens = await AuthSession.exchangeCodeAsync(
    {
      clientId: config.cognitoClientId,
      code,
      redirectUri: config.oauthRedirectUri,
      extraParams: { code_verifier: codeVerifier },
    },
    { tokenEndpoint: `https://${config.cognitoDomain}/oauth2/token` },
  );
  await storeSessionTokens(tokens);
}

export async function socialSignIn(
  provider: SocialProvider,
  options: { returnTo?: string | null } = {},
): Promise<SignInResult> {
  configureAuth();
  if (!socialSignInConfigured) throw new Error('Social sign-in is not configured.');

  const authorizationEndpoint = `https://${config.cognitoDomain}/oauth2/authorize`;
  const request = new AuthSession.AuthRequest({
    clientId: config.cognitoClientId,
    redirectUri: config.oauthRedirectUri,
    responseType: AuthSession.ResponseType.Code,
    scopes: ['openid', 'email', 'profile', 'aws.cognito.signin.user.admin'],
    usePKCE: true,
    extraParams: {
      identity_provider: provider === 'google' ? 'Google' : 'SignInWithApple',
    },
  });

  // Build the URL first so the verifier and state exist before the browser
  // opens; a kill during sign-in otherwise loses the code exchange.
  await request.makeAuthUrlAsync({ authorizationEndpoint });
  if (!request.codeVerifier) throw new Error('Could not start social sign-in.');

  await secureStorage
    .setItem(
      PENDING_OAUTH_KEY,
      encodePendingOAuth({
        state: request.state,
        codeVerifier: request.codeVerifier,
        returnTo: normalizeAuthReturnTo(options.returnTo),
      }),
    )
    .catch(() => {});

  // Stay marked as active until the code is exchanged, so the callback route
  // never tries to redeem the same single-use code in parallel.
  activeSocialFlow = true;
  try {
    const result = await request.promptAsync(
      { authorizationEndpoint },
      { preferEphemeralSession: false },
    );

    if (result.type === 'cancel' || result.type === 'dismiss') {
      await clearPendingSocialSignIn();
      return { done: false };
    }
    if (result.type !== 'success' || !result.params.code) {
      await clearPendingSocialSignIn();
      throw new Error(result.type === 'error' ? 'Social sign-in was refused.' : 'Sign-in failed.');
    }

    try {
      await exchangeSocialCode(result.params.code, request.codeVerifier);
    } finally {
      await clearPendingSocialSignIn();
    }

    return { done: true };
  } finally {
    activeSocialFlow = false;
  }
}

/**
 * Finishes a social sign-in that returned through the app scheme after the
 * app was restarted. Returns the route the athlete was originally heading to.
 */
export async function completeSocialSignInFromCallback(input: {
  code: string;
  state?: string | null;
}): Promise<{ returnTo: string | null }> {
  configureAuth();
  if (!socialSignInConfigured) throw new Error('Social sign-in is not configured.');

  const pending = await readPendingSocialSignIn();
  await clearPendingSocialSignIn();
  if (!pending) throw new Error('This sign-in has expired. Try again.');
  if (!input.state || input.state !== pending.state) {
    throw new Error('This sign-in could not be verified. Try again.');
  }

  await exchangeSocialCode(input.code, pending.codeVerifier);
  return { returnTo: pending.returnTo };
}

/**
 * Clears the Cognito browser session as well as the tokens on this device.
 * `hostedLogout` is disabled when the API rejects a stale token, because that
 * path must not interrupt the athlete with a browser window.
 */
export async function signOutLocally(
  options: { hostedLogout?: boolean } = {},
): Promise<void> {
  configureAuth();
  await clearPendingSocialSignIn();
  if (!cognitoConfigured) return;

  const hostedLogout = options.hostedLogout ?? true;
  if (hostedLogout && socialSignInConfigured && Platform.OS !== 'web') {
    try {
      const metadata = await cognitoUserPoolsTokenProvider.tokenOrchestrator.getOAuthMetadata();
      if (metadata?.oauthSignIn) {
        await WebBrowser.openAuthSessionAsync(
          buildCognitoLogoutUrl({
            domain: config.cognitoDomain,
            clientId: config.cognitoClientId,
            logoutUri: config.oauthLogoutUri,
          }),
          config.oauthLogoutUri,
        );
      }
    } catch {
      // A blocked or already-expired hosted session must not block sign-out.
    }
  }

  await signOut({ global: false }).catch(() => {});
  await secureStorage.clear().catch(() => {});
}

export async function loadAuthIdentity(): Promise<AuthIdentity | null> {
  configureAuth();
  if (!cognitoConfigured) return null;
  try {
    const [user, session] = await Promise.all([getCurrentUser(), fetchAuthSession()]);
    const idPayload = session.tokens?.idToken?.payload ?? {};
    return {
      userId: user.userId,
      username: user.username,
      email: typeof idPayload.email === 'string' ? idPayload.email : null,
      name: typeof idPayload.name === 'string' ? idPayload.name : null,
    };
  } catch {
    return null;
  }
}

export async function provisionAppSession(): Promise<{ needsOnboarding: boolean }> {
  return apiRequest<{ needsOnboarding: boolean }>('/api/user/auth/session', {
    method: 'POST',
    auth: 'required',
  });
}

export async function fetchCurrentProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/user/profile', { auth: 'required' });
}

export async function getProfilePhotoUrl(profile: UserProfile | null): Promise<string | null> {
  return profile?.profilePicUrl ?? null;
}

export { WebBrowser };
