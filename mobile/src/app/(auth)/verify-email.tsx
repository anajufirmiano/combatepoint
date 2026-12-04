import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { Text } from '@/components/text';
import { Button, TextField, TextLink } from '@/components/ui';
import {
  type ChangeEmailValues,
  changeEmailSchema,
  formatCountdown,
  retryAfterSeconds,
  type VerifyEmailValues,
  verifyEmailSchema,
} from '@/lib/auth-forms';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { usePendingVerification } from '@/stores/pending-verification';
import { useSession } from '@/stores/session';

const RESEND_SECONDS = 60;

function waitSeconds(wait?: string): number {
  const n = Number(wait);
  return wait != null && Number.isFinite(n) && n >= 0 ? n : RESEND_SECONDS;
}

/** Contagem regressiva baseada no relógio (não atrasa se o app ficar em segundo plano). */
function useCountdown(initial: number) {
  const [deadline, setDeadline] = useState(() => Date.now() + initial * 1000);
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline]);
  const restart = useCallback((seconds: number) => setDeadline(Date.now() + seconds * 1000), []);
  return { left, restart };
}

/**
 * Confirmação do e-mail: digitar o código de 6 números que chegou por e-mail.
 * Vem do cadastro (código já enviado) ou do login com conta não confirmada (`send=1`:
 * a tela pede um código novo ao abrir).
 */
export default function VerifyEmail() {
  const params = useLocalSearchParams<{ email: string; devCode?: string; wait?: string; send?: string }>();
  const signIn = useSession((s) => s.signIn);
  const pending = usePendingVerification();
  const [email, setEmail] = useState(params.email ?? pending.email ?? '');
  const [devCode, setDevCode] = useState(params.devCode);
  const [error, setError] = useState<string | null>(null);
  // wait=0: a conta foi criada, mas o e-mail não saiu; o reenvio fica liberado na hora
  const [notice, setNotice] = useState<string | null>(
    params.wait === '0' ? 'Não conseguimos enviar o código agora. Toque em Reenviar código.' : null,
  );
  const [editing, setEditing] = useState(false);
  const [resending, setResending] = useState(false);
  const { left, restart } = useCountdown(params.send ? 0 : waitSeconds(params.wait));

  const { control, handleSubmit, formState, reset } = useForm<VerifyEmailValues>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { code: '' },
  });
  const emailForm = useForm<ChangeEmailValues>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ code }) => {
    setError(null);
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/verify-email', {
        body: { email, code: code.trim() },
      });
      if (!data) throw apiError;
      pending.clear();
      await signIn(data); // e-mail confirmado: já entra na conta
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const resend = useCallback(async () => {
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      const { data, error: apiError, response } = await api.POST('/api/v1/auth/resend-verification', {
        body: { email },
      });
      if (response?.status === 429) {
        // Um código foi enviado há pouco: só espera o tempo que falta
        restart(retryAfterSeconds(response));
        return;
      }
      if (!data) throw apiError;
      setDevCode(data.debug_code ?? undefined);
      restart(data.resend_in_seconds ?? RESEND_SECONDS);
      setNotice('Enviamos um código novo. Confira também a caixa de spam.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setResending(false);
    }
  }, [email, restart]);

  // Vindo do login: manda um código novo assim que a tela abre
  const sentOnOpen = useRef(false);
  useEffect(() => {
    if (params.send && !sentOnOpen.current) {
      sentOnOpen.current = true;
      resend();
    }
  }, [params.send, resend]);

  const changeEmail = emailForm.handleSubmit(async ({ email: newEmail }) => {
    setError(null);
    setNotice(null);
    if (!pending.password) {
      router.replace('/register');
      return;
    }
    try {
      const { data, error: apiError } = await api.POST('/api/v1/auth/change-email', {
        body: { email, password: pending.password, new_email: newEmail.trim() },
      });
      if (!data) throw apiError;
      pending.set(data.email, pending.password);
      setEmail(data.email);
      setDevCode(data.debug_code ?? undefined);
      restart(data.resend_in_seconds ?? RESEND_SECONDS);
      reset({ code: '' });
      setEditing(false);
      setNotice(
        data.resend_in_seconds === 0
          ? 'E-mail corrigido, mas não conseguimos enviar o código agora. Toque em Reenviar código.'
          : 'E-mail corrigido. Enviamos um código novo para ele.',
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={font.title}>Confirme seu e-mail</Text>
          <Text style={styles.lead}>
            Enviamos um código de 6 números para <Text style={styles.email}>{email}</Text>. Ele vale por 15
            minutos.
          </Text>
        </View>
        {devCode ? (
          <View style={styles.dev} testID="dev-code">
            <Text style={font.label}>Modo desenvolvimento</Text>
            <Text style={styles.devCode}>{devCode}</Text>
          </View>
        ) : null}
        <View style={styles.group}>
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
                onSubmitEditing={() => onSubmit()}
                error={fieldState.error?.message}
              />
            )}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View>

        {/* Hierarquia: uma ação primária sólida; o reenvio é secundário (contorno neutro) */}
        <View style={styles.group}>
          <Button title="Confirmar e-mail" onPress={() => onSubmit()} loading={formState.isSubmitting} />
          <Button
            variant="secondary"
            title={left > 0 ? `Reenviar código em ${formatCountdown(left)}` : 'Reenviar código'}
            disabled={left > 0}
            loading={resending}
            onPress={resend}
            style={styles.resend}
          />
        </View>

        {editing ? (
          <View style={styles.editBox}>
            <Controller
              control={emailForm.control}
              name="email"
              render={({ field, fieldState }) => (
                <TextField
                  label="E-mail correto"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  value={field.value}
                  onChangeText={field.onChange}
                  onSubmitEditing={() => changeEmail()}
                  error={fieldState.error?.message}
                />
              )}
            />
            <Button
              variant="secondary"
              title="Enviar código para este e-mail"
              onPress={() => changeEmail()}
              loading={emailForm.formState.isSubmitting}
            />
            <TextLink subtle title="Cancelar" onPress={() => setEditing(false)} />
          </View>
        ) : null}

        {/* Ações terciárias no rodapé: links de texto discretos, lado a lado */}
        <View style={styles.footer}>
          {pending.password && !editing ? (
            <TextLink subtle title="Corrigir e-mail" onPress={() => setEditing(true)} />
          ) : null}
          <TextLink subtle title="Voltar para o login" onPress={() => router.replace('/login')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // flexGrow: o rodapé com os links fica no pé da tela, longe do botão principal
  container: { flexGrow: 1, padding: spacing.xl, gap: spacing.xl },
  header: { gap: spacing.sm },
  group: { gap: spacing.md },
  resend: { minHeight: 44 },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  lead: { ...font.body, color: colors.textSecondary },
  email: { fontFamily: font.label.fontFamily, color: colors.textPrimary },
  error: { color: colors.accent },
  notice: { ...font.caption },
  editBox: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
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
