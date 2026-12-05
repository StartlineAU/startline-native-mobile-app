import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { authErrorMessage } from '@/lib/auth/errors';
import { readCallbackParams } from '@/lib/auth/oauth';
import { takeAuthReturnTo } from '@/lib/auth/return-to';
import { clearPendingSocialSignIn, isSocialFlowActive } from '@/lib/auth/service';
import { colors, spacing } from '@/theme/tokens';

/**
 * Landing route for `com.startlineau.app://auth/callback`.
 *
 * When the app stayed alive, `socialSignIn` already exchanged the code and
 * this screen only carries the athlete onward. When Android or iOS restarted
 * the app while the system browser was open, the in-flight Promise is gone,
 * so the verifier saved before the browser opened is used to finish the
 * exchange here instead.
 */
export default function AuthCallbackScreen() {
  const auth = useAuth();
  const params = useLocalSearchParams();
  const { code, state, error: oauthError, errorDescription } = readCallbackParams(params);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const providerFailure = oauthError
    ? errorDescription || 'Sign-in was cancelled.'
    : null;
  const failure = completionError ?? providerFailure;
  const started = useRef(false);
  const redirected = useRef(false);

  useEffect(() => {
    if (auth.status !== 'authenticated' || redirected.current) return;
    redirected.current = true;
    router.replace(takeAuthReturnTo('/') as Href);
  }, [auth.status]);

  useEffect(() => {
    if (auth.status !== 'unauthenticated' || started.current) return;
    started.current = true;

    if (isSocialFlowActive()) {
      // The in-flight `socialSignIn` Promise owns this code.
      return;
    }

    if (oauthError) {
      void clearPendingSocialSignIn();
      return;
    }

    if (!code) return;

    (async () => {
      try {
        await auth.completeSocialSignIn({ code, state });
      } catch (err) {
        setCompletionError(authErrorMessage(err));
      }
    })();
  }, [auth, auth.status, code, state, oauthError, errorDescription]);

  const failed = Boolean(failure) || (auth.status === 'unauthenticated' && !code);

  return (
    <View style={styles.screen}>
      <AppText variant="eyebrow">Startline</AppText>
      <AppText variant="title" style={styles.title}>
        {failed ? 'Sign-in incomplete.' : 'Finishing sign-in…'}
      </AppText>
      {failed ? (
        <>
          <AppText variant="bodySmall" style={styles.body}>
            {failure ?? 'This sign-in did not complete. Return to the app and try again.'}
          </AppText>
          <Button label="Back to sign in" onPress={() => router.replace('/auth/sign-in')} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
});
