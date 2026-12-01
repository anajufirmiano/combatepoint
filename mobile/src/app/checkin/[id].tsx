import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { errorMessage } from '@/api/client';
import { useCheckinCode, useOccurrence } from '@/api/queries';
import { Text } from '@/components/text';
import { ErrorState, Loading } from '@/components/ui';
import { formatTimeRange } from '@/lib/dates';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';

/** Tela da academia: QR grande para os atletas escanearem na entrada. */
export default function CheckinQr() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const code = useCheckinCode(id);
  const occurrence = useOccurrence(id);

  if (code.isPending) return <Loading />;
  if (code.isError) return <ErrorState message={errorMessage(code.error)} onRetry={() => code.refetch()} />;

  return (
    <View style={styles.container}>
      {occurrence.data ? (
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={[font.heading, { textAlign: 'center' }]}>{occurrence.data.title}</Text>
          <Text style={styles.time}>{formatTimeRange(occurrence.data.starts_at, occurrence.data.ends_at)}</Text>
        </View>
      ) : null}
      <View style={styles.qr} accessibilityLabel="QR code de check-in">
        <QRCode value={code.data.qr_payload} size={260} color={colors.background} backgroundColor={colors.textPrimary} />
      </View>
      <Text style={font.caption}>Ou digite o código no app:</Text>
      <Text style={styles.code} selectable>
        {code.data.code}
      </Text>
      <Text style={[font.caption, { textAlign: 'center' }]}>
        O check-in abre 30 minutos antes do início e só vale perto da academia.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg, backgroundColor: colors.background },
  time: { ...font.numeric, color: colors.primary, fontSize: 16 },
  qr: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.textPrimary, borderWidth: 4, borderColor: colors.primary },
  code: { fontFamily: fonts.display, fontSize: 28, letterSpacing: 2, color: colors.textPrimary },
});
