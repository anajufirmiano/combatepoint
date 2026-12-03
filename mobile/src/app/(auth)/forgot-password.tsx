import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { Text } from '@/components/text';
import { Button, TextField } from '@/components/ui';
import { type ForgotValues, forgotSchema } from '@/lib/auth-forms';
import { colors, font, spacing } from '@/lib/theme';

export default function ForgotPassword() {
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/password/forgot', {
        body: { email },
      });
      if (!data) throw apiError;
      router.push({
        pathname: '/reset-password',
        params: { email, ...(data.debug_code ? { devCode: data.debug_code } : {}) },
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.title}>Esqueci minha senha</Text>
        <Text style={styles.lead}>
          Informe o e-mail da sua conta. Vamos enviar um código de 6 números para você criar uma senha nova.
        </Text>
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <TextField
              label="E-mail"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={field.value}
              onChangeText={field.onChange}
              onSubmitEditing={() => onSubmit()}
              error={fieldState.error?.message}
            />
          )}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Enviar código" onPress={() => onSubmit()} loading={formState.isSubmitting} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xl, gap: spacing.lg },
  lead: { ...font.body, color: colors.textSecondary },
  error: { color: colors.accent },
});
