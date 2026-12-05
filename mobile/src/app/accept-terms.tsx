import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, errorMessage, unwrap } from '@/api/client';
import {
  ADULT_CHECK_LABEL,
  ADULT_TEXT,
  CHILD_GUARDIAN_CHECK_LABEL,
  CHILD_GUARDIAN_TEXT,
  ConsentCheck,
  GUARDIAN_CHECK_LABEL,
  GUARDIAN_TEXT,
  TERMS_CHECK_LABEL,
  TermsLabel,
} from '@/components/consent';
import { Text } from '@/components/text';
import { Button, TextField, TextLink } from '@/components/ui';
import { isFullName } from '@/lib/auth-forms';
import { signOutAndUnregister } from '@/lib/sign-out';
import { colors, font, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

/**
 * Contas criadas antes do aceite (ou quando os Termos mudam) passam por aqui
 * antes de usar o app. O aceite fica registrado na API com a versão e a data.
 */
export default function AcceptTerms() {
  const setUser = useSession((s) => s.setUser);
  const need = useSession((s) => s.user?.consent_requirement ?? 'none');
  const [accepted, setAccepted] = useState(false);
  const [extra, setExtra] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameMissing = need === 'child_guardian' && !isFullName(guardianName);
  const ready = accepted && (need === 'none' || extra) && !nameMissing;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = {
        accept_terms: accepted,
        ...(need === 'guardian' || need === 'child_guardian' ? { guardian_consent: extra } : {}),
        ...(need === 'child_guardian' ? { guardian_name: guardianName.trim() } : {}),
        ...(need === 'adult' ? { adult_declaration: extra } : {}),
      };
      const me = await unwrap(api.POST('/api/v1/me/accept-terms', { body }));
      setUser(me);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.title}>Termos e privacidade</Text>
        <Text style={font.body}>
          Para continuar usando o CombatePoint, leia e aceite os Termos de Uso e a Política de Privacidade. Eles
          explicam como usamos seus dados e o que vale nos treinos.
        </Text>
        <ConsentCheck checked={accepted} onChange={setAccepted} label={TERMS_CHECK_LABEL}>
          <TermsLabel />
        </ConsentCheck>
        {need === 'child_guardian' ? (
          <TextField
            label="Nome completo do responsável"
            autoCapitalize="words"
            value={guardianName}
            onChangeText={setGuardianName}
          />
        ) : null}
        {need === 'guardian' || need === 'child_guardian' ? (
          <ConsentCheck
            checked={extra}
            onChange={setExtra}
            label={need === 'child_guardian' ? CHILD_GUARDIAN_CHECK_LABEL : GUARDIAN_CHECK_LABEL}>
            <Text style={font.body}>{need === 'child_guardian' ? CHILD_GUARDIAN_TEXT : GUARDIAN_TEXT}</Text>
          </ConsentCheck>
        ) : null}
        {need === 'adult' ? (
          <ConsentCheck checked={extra} onChange={setExtra} label={ADULT_CHECK_LABEL}>
            <Text style={font.body}>{ADULT_TEXT}</Text>
          </ConsentCheck>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Continuar" onPress={save} loading={saving} disabled={!ready} />
        <TextLink title="Sair da conta" onPress={() => void signOutAndUnregister()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg },
  error: { color: colors.accent },
});
