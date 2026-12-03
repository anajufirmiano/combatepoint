import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { Text } from '@/components/text';
import { Button, TextField, TextLink } from '@/components/ui';
import { type ResetValues, resetSchema } from '@/lib/auth-forms';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function ResetPassword() {
  const params = useLocalSearchParams<{ email: string; devCode?: string }>();
  const email = params.email ?? '';
  const signIn = useSession((s) => s.signIn);
  const [devCode, setDevCode] = useState(params.devCode);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async ({ code, password }) => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/password/reset', {
        body: { email, code: code.trim(), new_password: password },
      });
      if (!data) throw apiError;
      await signIn(data); // senha trocada: já entra na conta
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const resend = async () => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/password/forgot', { body: { email } });
      if (!data) throw apiError;
      setDevCode(data.debug_code ?? undefined);
      setNotice('Se for possível enviar, um código novo chega em instantes. Espere 1 minuto entre pedidos.');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.title}>Nova senha</Text>
        <Text style={styles.lead}>
          Se <Text style={styles.email}>{email}</Text> estiver cadastrado, o código chegou por e-mail. Ele vale
          por 30 minutos.
        </Text>
        {devCode ? (
          <View style={styles.dev} testID="dev-code">
            <Text style={font.label}>Modo desenvolvimento</Text>
            <Text style={styles.devCode}>{devCode}</Text>
          </View>
        ) : null}
        <Controller
          control={control}
          name="code"
          render={({ field, fieldState }) => (
            <TextField
              label="Código de 6 números"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <TextField
              label="Nova senha"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder="Mínimo de 8 caracteres"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="confirm"
          render={({ field, fieldState }) => (
            <TextField
              label="Confirmar nova senha"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              value={field.value}
              onChangeText={field.onChange}
              onSubmitEditing={() => onSubmit()}
              error={fieldState.error?.message}
            />
          )}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <Button title="Salvar nova senha" onPress={() => onSubmit()} loading={formState.isSubmitting} />
        <TextLink title="Reenviar código" onPress={resend} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xl, gap: spacing.lg },
  lead: { ...font.body, color: colors.textSecondary },
  email: { fontFamily: font.label.fontFamily, color: colors.textPrimary },
  error: { color: colors.accent },
  notice: { ...font.caption },
  dev: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: tints.primary,
  },
  devCode: { ...font.numeric, fontSize: 24, letterSpacing: 4, color: colors.primary },
});
