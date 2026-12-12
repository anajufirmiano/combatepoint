import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useQrCheckIn } from '@/api/queries';
import type { UnlockedMilestone } from '@/api/types';
import { MilestoneModal } from '@/components/milestone-modal';
import { Text } from '@/components/text';
import { Button, TextField } from '@/components/ui';
import { parseCheckinPayload } from '@/lib/checkin';
import { colors, font, radius, spacing } from '@/lib/theme';

/** Atleta escaneia o QR mostrado pela academia (ou digita o código). */
export default function ScanCheckin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const checkIn = useQrCheckIn(id);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');
  const [milestone, setMilestone] = useState<UnlockedMilestone | null>(null);
  const busy = useRef(false);

  const submit = async (raw: string) => {
    if (busy.current) return;
    const parsed = parseCheckinPayload(raw);
    if (!parsed) return setError('Este QR não é de check-in do CombatePoint.');
    if (parsed.occurrenceId && parsed.occurrenceId !== id) return setError('Este QR é de outro treino.');
    busy.current = true;
    setError(null);
    try {
      let location = null;
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
      const result = await checkIn.mutateAsync({ code: parsed.code, location });
      // Bateu um novo marco: mostra o card de parabéns antes de voltar
      if (result.unlocked_milestone) setMilestone(result.unlocked_milestone);
      else router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      busy.current = false;
    }
  };

  return (
    <View style={styles.container}>
      {permission?.granted ? (
        <View style={styles.camera}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={checkIn.isPending || milestone ? undefined : ({ data }) => void submit(data)}
          />
          <View style={styles.frame} pointerEvents="none" />
        </View>
      ) : (
        <View style={[styles.camera, styles.center]}>
          <Text style={[font.body, { textAlign: 'center' }]}>Precisamos da câmera para ler o QR da academia.</Text>
          <Button title="Liberar câmera" onPress={requestPermission} />
        </View>
      )}
      <Text style={font.caption}>Também usamos sua localização para confirmar que você está na academia.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TextField label="Ou digite o código" autoCapitalize="none" autoCorrect={false} value={manual} onChangeText={setManual} />
      <Button title="Fazer check-in" loading={checkIn.isPending} disabled={!manual.trim()} onPress={() => submit(manual)} />
      <MilestoneModal
        milestone={milestone}
        onContinue={() => {
          setMilestone(null);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.background },
  camera: { height: 320, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  frame: { position: 'absolute', top: 50, left: 50, right: 50, bottom: 50, borderWidth: 3, borderColor: colors.primary, borderRadius: radius.md },
  error: { color: colors.accent },
});
