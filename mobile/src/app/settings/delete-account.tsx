import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { errorMessage } from '@/api/client';
import { useDeleteAccount } from '@/api/queries';
import { Text } from '@/components/text';
import { Button, Card, TextField } from '@/components/ui';
import { colors, font, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function DeleteAccount() {
  const isGym = useSession((s) => s.user?.role === 'gym');
  const signOut = useSession((s) => s.signOut);
  const remove = useDeleteAccount();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const confirm = () =>
    Alert.alert('Excluir conta de vez?', 'Não dá para desfazer.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () =>
          remove.mutate(password, {
            // A conta já não existe no servidor: só limpa a sessão local.
            onSuccess: () => void signOut(),
            onError: (e) => setError(errorMessage(e)),
          }),
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.heading}>O que acontece</Text>
        <Card>
          {isGym ? (
            <>
              <Text style={font.body}>• Sua academia e todos os treinos dela saem do mapa.</Text>
              <Text style={font.body}>• Logo, fotos e lista de inscritos são apagados.</Text>
            </>
          ) : (
            <>
              <Text style={font.body}>• Suas presenças confirmadas são canceladas e as vagas, liberadas.</Text>
              <Text style={font.body}>• Seu perfil, foto e fotos postadas são apagados.</Text>
            </>
          )}
          <Text style={font.body}>• Seus avisos, áreas de alerta e favoritos somem.</Text>
        </Card>
        <TextField
          label="Digite sua senha para confirmar"
          secureTextEntry
          autoComplete="current-password"
          value={password}
          onChangeText={(t) => {
            setPassword(t);
            setError(null);
          }}
          error={error ?? undefined}
        />
        <Button title="Excluir minha conta" variant="danger" disabled={!password} loading={remove.isPending} onPress={confirm} />
        <Text style={styles.hint}>Se quiser só dar um tempo, é só sair da conta.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  hint: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
});
