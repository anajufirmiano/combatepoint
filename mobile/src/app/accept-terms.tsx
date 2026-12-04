import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, errorMessage, unwrap } from '@/api/client';
import { ConsentCheck, GUARDIAN_CHECK_LABEL, TERMS_CHECK_LABEL, TermsLabel } from '@/components/consent';
import { Text } from '@/components/text';
import { Button, TextLink } from '@/components/ui';
import { signOutAndUnregister } from '@/lib/sign-out';
import { colors, font, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

/**
 * Contas criadas antes do aceite (ou quando os Termos mudam) passam por aqui
 * antes de usar o app. O aceite fica registrado na API com a versão e a data.
 */
export default function AcceptTerms() {
  const setUser = useSession((s) => s.setUser);
  const isAthlete = useSession((s) => s.user?.role === 'athlete');
  const [accepted, setAccepted] = useState(false);
  const [guardian, setGuardian] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const me = await unwrap(
        api.POST('/api/v1/me/accept-terms', { body: { accept_terms: accepted, guardian_consent: guardian } }),
      );
      setUser(me);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={font.title}>Termos e privacidade</Text>
        <Text style={font.body}>
          Para continuar usando o CombatePoint, leia e aceite os Termos de Uso e a Política de Privacidade. Eles
          explicam como usamos seus dados e o que vale nos treinos.
        </Text>
        <ConsentCheck checked={accepted} onChange={setAccepted} label={TERMS_CHECK_LABEL}>
          <TermsLabel />
        </ConsentCheck>
        {isAthlete ? (
          <ConsentCheck checked={guardian} onChange={setGuardian} label={GUARDIAN_CHECK_LABEL}>
            <Text style={font.body}>Se você tem menos de 18 anos: sou o responsável legal ou tenho a autorização dele.</Text>
          </ConsentCheck>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Continuar" onPress={save} loading={saving} disabled={!accepted} />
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
