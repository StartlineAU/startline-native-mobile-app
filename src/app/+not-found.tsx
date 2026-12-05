import { router, usePathname } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { STARTLINE_WEB_ORIGIN } from '@/lib/deep-links';
import { colors, spacing } from '@/theme/tokens';

export default function NotFoundScreen() {
  const pathname = usePathname();
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScreenHeader title="Not found" eyebrow="Startline" />
      <EmptyState
        icon={<Compass size={24} color={colors.primary} />}
        title="This page is on the website."
        body="The link opened the app, but there is no matching screen yet."
        action={
          <View style={styles.actions}>
            <Button
              label="Open on startlineau.com"
              icon={<Compass size={16} color={colors.primaryInk} />}
              onPress={() => void Linking.openURL(`${STARTLINE_WEB_ORIGIN}${path}`)}
            />
            <Button
              label="Back to Startline"
              variant="ghost"
              onPress={() => router.replace('/')}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  actions: { gap: spacing.sm },
});
