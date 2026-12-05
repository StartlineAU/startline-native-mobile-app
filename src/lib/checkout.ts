import { apiRequest } from '@/lib/api';

/**
 * Browser and native clients share the checkout status contract (#569).
 *
 * Checkout only authorises the card on this backend. The entries are written
 * and the card captured by the webhook, or by `/api/checkout/status` once the
 * webhook has had a head start. The app must therefore wait for the backend to
 * say `confirmed` rather than treating PaymentSheet closing as success.
 */
export type CheckoutStatus =
  | { state: 'confirmed' }
  | { state: 'pending' }
  | { state: 'not_confirmed'; charged: boolean; message: string };

export type CheckoutOutcome =
  | { state: 'confirmed' }
  | { state: 'not_confirmed'; charged: boolean; message: string }
  /** Still waiting when we stopped looking. The athlete is emailed either way. */
  | { state: 'timeout' };

export const STILL_CONFIRMING_MESSAGE =
  "We're still confirming your place. You'll get an email within a few minutes: either your confirmation, or a note that you haven't been charged.";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Stamp the terms acceptance on the PaymentIntent before charging. The webhook
 * stores `waiverAccepted` from this stamp, and the web review step calls this
 * before confirming the card; the native flow has to do the same.
 */
export async function acceptCheckoutTerms(clientSecret: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/checkout/accept-terms', {
    method: 'POST',
    auth: 'optional',
    body: { clientSecret },
  });
}

export async function waitForCheckoutConfirmation(
  clientSecret: string,
  {
    timeoutMs = 60_000,
    intervalMs = 1_500,
    signal,
  }: { timeoutMs?: number; intervalMs?: number; signal?: AbortSignal } = {},
): Promise<CheckoutOutcome> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) break;
    try {
      const status = await apiRequest<CheckoutStatus>('/api/checkout/status', {
        method: 'POST',
        auth: 'optional',
        body: { clientSecret },
        signal,
      });
      if (status.state === 'confirmed') return { state: 'confirmed' };
      if (status.state === 'not_confirmed') {
        return {
          state: 'not_confirmed',
          charged: Boolean(status.charged),
          message: status.message || STILL_CONFIRMING_MESSAGE,
        };
      }
    } catch {
      if (signal?.aborted) break;
      // Pending, a rate limit or a server hiccup: look again shortly.
    }
    await sleep(intervalMs);
  }
  return { state: 'timeout' };
}
