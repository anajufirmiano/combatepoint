import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';
import { z } from 'zod';

import { api, errorMessage } from '@/api/client';
import { Icon, type IconName } from '@/components/icon';
import { Button, TextField } from '@/components/ui';
import { emailSchema, passwordSchema } from '@/lib/forms';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { useSession } from '@/stores/session';

const schema = z.object({
  role: z.enum(['athlete', 'gym']),
  email: emailSchema,
  password: passwordSchema,
});
type Form = z.infer<typeof schema>;

const ROLES: { value: Form['role']; title: string; text: string; icon: IconName }[] = [
  {
    value: 'athlete',
    title: 'Sou atleta',
    text: 'Quero achar treinos livres e confirmar presença.',
    icon: 'fight',
  },
  {
    value: 'gym',
    title: 'Sou academia',
    text: 'Quero divulgar open mats e sparrings da minha academia.',
    icon: 'group',
  },
];

export default function Register() {
  const signIn = useSession((s) => s.signIn);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'athlete', email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/register', { body: values });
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
        <Text style={font.title}>Criar conta</Text>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <View style={{ gap: spacing.md }}>
              {ROLES.map((r) => {
                const selected = field.value === r.value;
                return (
                  <Pressable
                    key={r.value}
                    accessibilityRole="radio"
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
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        {error ? <Text style={{ color: colors.accent }}>{error}</Text> : null}
        <Button title="Continuar" onPress={() => onSubmit()} loading={formState.isSubmitting} />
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
});
