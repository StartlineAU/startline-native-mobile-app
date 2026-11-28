import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, CheckCircle2, Clock, MapPin, Ticket } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, EmptyState } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useAthleteTicket } from '@/hooks/useEvents';
import { apiErrorMessage } from '@/lib/api';
import { formatLongDate, formatTime, stripHtml } from '@/lib/format';
import { colors, radius, spacing } from '@/theme/tokens';
import type { AthleteTicketEntry } from '@/types/api';

export default function TicketScreen() {
  const auth = useAuth();
  const params = useLocalSearchParams<{ eventId: string }>();
  const eventId = Array.isArray(params.eventId) ? params.eventId[0] : params.eventId;
  const query = useAthleteTicket(eventId, auth.status === 'authenticated');

  const signIn = () =>
    router.push({
      pathname: '/auth/sign-in',
      params: { returnTo: `/tickets/${eventId}` },
    });

  if (auth.status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (auth.status === 'unauthenticated') {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScreenHeader title="Your ticket" close />
        <EmptyState
          icon={<Ticket size={24} color={colors.primary} />}
          title="Sign in to see your ticket."
          body="Your QR ticket is tied to the account that holds the entry."
          action={<Button label="Sign in" onPress={signIn} />}
        />
      </SafeAreaView>
    );
  }

  if (query.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScreenHeader title="Your ticket" close />
        <EmptyState
          title="Ticket unavailable."
          body={query.isError ? apiErrorMessage(query.error) : 'No ticket was found for this event.'}
          action={<Button label="Try again" onPress={() => void query.refetch()} />}
        />
      </SafeAreaView>
    );
  }

  const ticket = query.data;
  const event = ticket.event;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScreenHeader title="Your ticket" eyebrow={event.title} close />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }>
        <View style={styles.hero}>
          <AppText variant="eyebrow">Race-day entry</AppText>
          <AppText variant="displayItalic" style={styles.title}>
            {event.title}
          </AppText>
          <View style={styles.meta}>
            <View style={styles.metaRow}>
              <CalendarDays size={15} color={colors.primary} />
              <AppText variant="bodySmall">
                {formatLongDate(event.eventDate)} · {formatTime(event.startTime)}
              </AppText>
            </View>
            <View style={styles.metaRow}>
              <MapPin size={15} color={colors.primary} />
              <AppText variant="bodySmall">
                {event.venue}, {event.city} {event.state.toUpperCase()}
              </AppText>
            </View>
          </View>
        </View>

        {ticket.entries.map((entry) => (
          <TicketEntryCard
            key={entry.id}
            entry={entry}
            showsWaves={event.showsWaves}
            showsBibs={event.showsBibs}
            timeZone={event.timeZone}
          />
        ))}

        {ticket.announcements.length > 0 ? (
          <View style={styles.section}>
            <AppText variant="eyebrow">From the organiser</AppText>
            <AppText variant="title" style={styles.sectionTitle}>
              Announcements
            </AppText>
            {ticket.announcements.map((announcement) => (
              <Card key={announcement.id} style={styles.announcement}>
                <AppText variant="heading">{announcement.title}</AppText>
                <AppText variant="bodySmall">{stripHtml(announcement.bodyHtml)}</AppText>
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function TicketEntryCard({
  entry,
  showsWaves,
  showsBibs,
  timeZone,
}: {
  entry: AthleteTicketEntry;
  showsWaves: boolean;
  showsBibs: boolean;
  timeZone: string;
}) {
  const confirmed = entry.status === 'CONFIRMED';
  const active = confirmed && !entry.detailsPending;
  const checkedInTime = entry.checkedInAt
    ? new Date(entry.checkedInAt).toLocaleTimeString('en-AU', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;

  return (
    <Card style={styles.ticketCard}>
      <View style={styles.ticketHeader}>
        <View style={styles.flex}>
          <AppText variant="heading">{entry.athleteName}</AppText>
          <AppText variant="bodySmall" style={styles.muted}>
            {entry.ticketLabel || 'Entry'}
          </AppText>
        </View>
        <View
          style={[
            styles.statusPill,
            active || entry.detailsPending ? styles.statusActive : styles.statusInactive,
          ]}>
          <AppText
            variant="meta"
            style={active || entry.detailsPending ? styles.accent : styles.warning}>
            {entry.detailsPending
              ? 'Details needed'
              : confirmed
                ? 'Entered'
                : entry.status === 'REFUNDED'
                  ? 'Refunded'
                  : 'Withdrawn'}
          </AppText>
        </View>
      </View>

      {entry.detailsPending ? (
        <AppText variant="bodySmall" style={styles.muted}>
          This team place still needs the athlete&apos;s details before a ticket is available.
        </AppText>
      ) : null}

      {active && entry.qrPayload ? (
        <View style={styles.qrBlock}>
          <View style={styles.qrFrame}>
            <QRCode
              value={entry.qrPayload}
              size={224}
              color="#141414"
              backgroundColor="#ffffff"
              ecl="M"
              testID={`ticket-qr-${entry.id}`}
            />
          </View>
          <AppText variant="meta" style={styles.qrLabel}>
            Show this QR at the gate
          </AppText>
          <AppText variant="bodySmall" style={styles.qrHelp}>
            Each athlete has their own ticket. Team members check in separately.
          </AppText>
        </View>
      ) : null}

      {active && (showsWaves || showsBibs) ? (
        <View style={styles.entryMeta}>
          {showsWaves ? (
            <View style={styles.entryMetaCell}>
              <AppText variant="meta" style={styles.mutedDark}>
                Wave
              </AppText>
              <AppText variant="heading">{entry.waveLabel || 'To be assigned'}</AppText>
              {entry.waveStartTime ? (
                <AppText variant="bodySmall" style={styles.muted}>
                  Starts {formatTime(entry.waveStartTime)}
                </AppText>
              ) : null}
            </View>
          ) : null}
          {showsBibs ? (
            <View style={styles.entryMetaCell}>
              <AppText variant="meta" style={styles.mutedDark}>
                Bib
              </AppText>
              <AppText variant="displayItalic" style={styles.bib}>
                {entry.bibNumber ? `#${entry.bibNumber}` : 'TBC'}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {active && entry.checkedInAt ? (
        <View style={styles.checkedIn}>
          <CheckCircle2 size={17} color={colors.primary} />
          <AppText variant="bodySmall" style={styles.accent}>
            Checked in at {checkedInTime}
          </AppText>
        </View>
      ) : active ? (
        <View style={styles.checkedIn}>
          <Clock size={16} color={colors.muted} />
          <AppText variant="bodySmall" style={styles.muted}>
            The organiser will scan this ticket at the gate.
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  hero: { gap: spacing.sm, paddingTop: spacing.sm },
  title: { fontSize: 38, lineHeight: 37 },
  meta: { gap: spacing.sm, marginTop: spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  section: { gap: spacing.md, marginTop: spacing.lg },
  sectionTitle: { marginTop: -spacing.sm },
  announcement: { gap: spacing.sm },
  ticketCard: { gap: spacing.lg },
  ticketHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1 },
  muted: { color: colors.muted },
  mutedDark: { color: colors.mutedDark },
  accent: { color: colors.primary },
  warning: { color: colors.warning },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  statusInactive: { borderColor: colors.raised, backgroundColor: colors.surfaceAlt },
  qrBlock: { alignItems: 'center', gap: spacing.sm },
  qrFrame: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: '#ffffff',
  },
  qrLabel: { color: colors.text, letterSpacing: 1 },
  qrHelp: { color: colors.muted, textAlign: 'center', maxWidth: 290 },
  entryMeta: {
    flexDirection: 'row',
    gap: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  entryMetaCell: { gap: 4 },
  bib: { color: colors.primary, fontSize: 32, lineHeight: 33 },
  checkedIn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
