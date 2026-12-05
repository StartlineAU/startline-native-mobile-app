import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { colors, spacing } from '@/theme/tokens';

/**
 * Cognito's hosted-UI logout returns here. The app clears its own tokens in
 * `signOutLocally`; this route closes the browser round-trip and carries the
 * athlete back to the signed-out home screen.
 */
export default function AuthSignOutScreen() {
  const auth = useAuth();

  useEffect(() => {
    if (auth.status === 'unauthenticated') router.replace('/');
  }, [auth.status]);

  return (
    <View style={styles.screen}>
      <AppText variant="eyebrow">Startline</AppText>
      <AppText variant="title" style={styles.title}>
        Signed out.
      </AppText>
      <AppText variant="bodySmall" style={styles.body}>
        Your session has ended on this device.
      </AppText>
      <Button label="Back to Startline" onPress={() => router.replace('/')} />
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
