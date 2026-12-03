import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Button, TextField, TextLink } from '@/components/ui';
import { type RegisterValues, registerSchema } from '@/lib/auth-forms';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { useSession } from '@/stores/session';

const ROLES: { value: RegisterValues['role']; title: string; text: string; icon: IconName }[] = [
  {
    value: 'athlete',
    title: 'Atleta',
    text: 'Quero achar treinos livres e confirmar presença.',
    icon: 'fight',
  },
  {
    value: 'gym',
    title: 'Academia / Organizador',
    text: 'Quero divulgar open mats e sparrings.',
    icon: 'group',
  },
];

export default function Register() {
  const signIn = useSession((s) => s.signIn);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'athlete', full_name: '', email: '', password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async ({ confirm: _confirm, ...values }) => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/register', { body: values });
      if (!data) throw apiError;
      await signIn(data); // conta criada já entra; o layout leva para o onboarding
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={font.title}>Criar conta</Text>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <View accessibilityRole="radiogroup" style={{ gap: spacing.md }}>
              <Text style={font.label}>Perfil inicial</Text>
              {ROLES.map((r) => {
                const selected = field.value === r.value;
                return (
                  <Pressable
                    key={r.value}
                    accessibilityRole="radio"
                    accessibilityLabel={r.title}
                    accessibilityState={{ selected }}
                    onPress={() => field.onChange(r.value)}
                    style={[styles.role, selected && styles.roleSelected]}>
                    <Icon name={r.icon} size={28} color={selected ? colors.primary : colors.textSecondary} />
                    <View style={{ flex: 1 }}>
                      <Text style={font.heading}>{r.title}</Text>
                      <Text style={font.caption}>{r.text}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        />
        <Controller
          control={control}
          name="full_name"
          render={({ field, fieldState }) => (
            <TextField
              label="Nome completo"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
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
              label="Confirmar senha"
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
        <Button title="Criar conta" onPress={() => onSubmit()} loading={formState.isSubmitting} />
        <View style={styles.footer}>
          <Text style={font.caption}>Já tem conta?</Text>
          <TextLink title="Entrar" onPress={() => router.replace('/login')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xl, gap: spacing.lg },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  roleSelected: { borderColor: colors.primary, backgroundColor: tints.primary },
  error: { color: colors.accent },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
