import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';
import { z } from 'zod';

import { api, errorMessage } from '@/api/client';
import { Button, TextField, TextLink } from '@/components/ui';
import { isEmailNotVerified } from '@/lib/auth-forms';
import { emailSchema } from '@/lib/forms';
import { colors, font, spacing } from '@/lib/theme';
import { usePendingVerification } from '@/stores/pending-verification';
import { useSession } from '@/stores/session';

const schema = z.object({ email: emailSchema, password: z.string().min(1, 'Informe a senha') });
type Form = z.infer<typeof schema>;

export default function Login() {
  const signIn = useSession((s) => s.signIn);
  const setPending = usePendingVerification((s) => s.set);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const { data, error: apiError, response } = await api.POST('/api/v1/auth/login', { body: values });
      if (isEmailNotVerified(response)) {
        // Senha certa, e-mail ainda não confirmado: vai para o código (e pede um novo)
        const email = values.email.trim();
        setPending(email, values.password);
        router.push({ pathname: '/verify-email', params: { email, send: '1' } });
        return;
      }
      if (!data) throw apiError;
      await signIn(data);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.title}>Entrar</Text>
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
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <TextField
              label="Senha"
              secureTextEntry
              autoComplete="current-password"
              value={field.value}
              onChangeText={field.onChange}
              onSubmitEditing={() => onSubmit()}
              error={fieldState.error?.message}
            />
          )}
        />
        <TextLink title="Esqueci minha senha" align="flex-end" onPress={() => router.push('/forgot-password')} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Entrar" onPress={() => onSubmit()} loading={formState.isSubmitting} />
        <View style={styles.footer}>
          <Text style={font.caption}>Ainda não tem conta?</Text>
          <TextLink title="Criar conta" onPress={() => router.replace('/register')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xl, gap: spacing.lg },
  error: { color: colors.accent },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
