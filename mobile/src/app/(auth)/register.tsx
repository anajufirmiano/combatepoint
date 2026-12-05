import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { type Control, Controller, useController, useForm, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { useModalities } from '@/api/queries';
import type { LatLng } from '@/api/types';
import { BirthDateField, ModalityGraduationList, SexPicker } from '@/components/athlete-fields';
import { VisitorFeePicker } from '@/components/gym/visitor-fee';
import { HomeGymPicker } from '@/components/gym-picker';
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
import { Icon, type IconName } from '@/components/icon';
import { LocationPicker } from '@/components/location-picker';
import { ModalityChips } from '@/components/modality-picker';
import { Text } from '@/components/text';
import { Button, Loading, SectionTitle, TextField, TextLink } from '@/components/ui';
import { FALLBACK_LOCATION, useCurrentLocation } from '@/hooks/use-location';
import { isChild, isMinor, type RegisterValues, registerBody, registerSchema } from '@/lib/auth-forms';
import { ageFromText, athleteModalities, keepValidGraduation } from '@/lib/grading';
import { EMPTY_VISITOR_FEE } from '@/lib/visitor-fee';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { usePendingVerification } from '@/stores/pending-verification';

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

type ModalitiesError = { message?: string } & ({ rank_id?: { message?: string } } | undefined)[];

/**
 * Cadastro em seções bem separadas (perfil, dados do perfil, acesso e
 * consentimento), com respiro maior entre seções do que entre campos.
 */
export default function Register() {
  const setPending = usePendingVerification((s) => s.set);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'athlete',
      full_name: '',
      gym_name: '',
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      state: '',
      modality_ids: [],
      instagram: '',
      whatsapp: '',
      head_instructor: '',
      visitor_fee: EMPTY_VISITOR_FEE,
      birth: '',
      modalities: [],
      email: '',
      password: '',
      confirm: '',
      accept_terms: false,
      guardian_consent: false,
      guardian_name: '',
      adult_declaration: false,
    },
  });
  const role = useWatch({ control, name: 'role' });
  const birth = useWatch({ control, name: 'birth' });
  const minor = role === 'athlete' && isMinor(birth);
  const child = role === 'athlete' && isChild(birth);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const body = registerBody(values, values.location ?? FALLBACK_LOCATION);
      const { data, error: apiError } = await api.POST('/api/v1/auth/register', { body });
      if (!data) throw apiError;
      // Conta criada: a sessão só sai depois de confirmar o e-mail com o código
      setPending(data.email, values.password);
      router.replace({
        pathname: '/verify-email',
        params: {
          email: data.email,
          wait: String(data.resend_in_seconds),
          ...(data.debug_code ? { devCode: data.debug_code } : {}),
        },
      });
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
        {role === 'athlete' ? <AthleteFields control={control} /> : <GymFields control={control} />}
        <Section title="Acesso">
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
        </Section>
        <Section>
          {child ? (
            <Controller
              control={control}
              name="guardian_name"
              render={({ field, fieldState }) => (
                <TextField
                  label="Nome completo do responsável"
                  autoCapitalize="words"
                  value={field.value ?? ''}
                  onChangeText={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          ) : null}
          {minor ? (
            <Controller
              control={control}
              name="guardian_consent"
              render={({ field, fieldState }) => (
                <ConsentCheck
                  checked={!!field.value}
                  onChange={field.onChange}
                  label={child ? CHILD_GUARDIAN_CHECK_LABEL : GUARDIAN_CHECK_LABEL}
                  error={fieldState.error?.message}>
                  <Text style={font.body}>{child ? CHILD_GUARDIAN_TEXT : GUARDIAN_TEXT}</Text>
                </ConsentCheck>
              )}
            />
          ) : null}
          {role === 'gym' ? (
            <Controller
              control={control}
              name="adult_declaration"
              render={({ field, fieldState }) => (
                <ConsentCheck
                  checked={!!field.value}
                  onChange={field.onChange}
                  label={ADULT_CHECK_LABEL}
                  error={fieldState.error?.message}>
                  <Text style={font.body}>{ADULT_TEXT}</Text>
                </ConsentCheck>
              )}
            />
          ) : null}
          <Controller
            control={control}
            name="accept_terms"
            render={({ field, fieldState }) => (
              <ConsentCheck
                checked={!!field.value}
                onChange={field.onChange}
                label={TERMS_CHECK_LABEL}
                error={fieldState.error?.message}>
                <TermsLabel />
              </ConsentCheck>
            )}
          />
        </Section>
        <View style={styles.submit}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Criar conta" onPress={() => onSubmit()} loading={formState.isSubmitting} />
          <View style={styles.footer}>
            <Text style={font.caption}>Já tem conta?</Text>
            <TextLink title="Entrar" onPress={() => router.replace('/login')} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * Perfil Atleta em três seções: Sobre você (nome, nascimento e sexo),
 * Modalidades (uma ou mais, cada uma com a graduação para a idade) e a
 * academia que frequenta.
 */
function AthleteFields({ control }: { control: Control<RegisterValues> }) {
  const modalities = useModalities();
  const birth = useWatch({ control, name: 'birth' });
  const { field: chosen, fieldState: chosenState } = useController({ control, name: 'modalities' });
  const age = ageFromText(birth);
  const options = modalities.data ? athleteModalities(modalities.data) : [];
  // Se a idade mudar, some a faixa (ou os graus) que não vale mais para ela
  const current = chosen.value ?? [];
  const valid = current.map((v) => {
    const m = options.find((o) => o.id === v.modality_id);
    return m ? keepValidGraduation(m, age, v) : v;
  });
  const changed = valid.some((v, i) => v.rank_id !== current[i].rank_id || v.degree !== current[i].degree);
  const setChosen = chosen.onChange;
  useEffect(() => {
    if (changed) setChosen(valid);
  }, [changed, valid, setChosen]);
  const modalitiesError = chosenState.error as ModalitiesError | undefined;
  const itemErrors = Array.isArray(modalitiesError) ? modalitiesError.map((e) => e?.rank_id?.message) : undefined;

  return (
    <>
      <Section title="Sobre você">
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
          name="birth"
          render={({ field, fieldState }) => (
            <BirthDateField value={field.value ?? ''} onChange={field.onChange} error={fieldState.error?.message} />
          )}
        />
        <Controller
          control={control}
          name="sex"
          render={({ field, fieldState }) => <SexPicker value={field.value} onChange={field.onChange} error={fieldState.error?.message} />}
        />
      </Section>
      <Section title="Modalidades">
        {modalities.data ? (
          <ModalityGraduationList
            modalities={options}
            age={age}
            value={changed ? valid : current}
            onChange={setChosen}
            error={modalitiesError?.message}
            itemErrors={itemErrors}
          />
        ) : (
          <Loading />
        )}
      </Section>
      <Section title="Onde treina">
        <Controller
          control={control}
          name="home_gym"
          render={({ field }) => <HomeGymPicker value={field.value} onChange={field.onChange} />}
        />
      </Section>
    </>
  );
}

type Field = 'gym_name' | 'street' | 'number' | 'neighborhood' | 'city' | 'state' | 'instagram' | 'whatsapp' | 'head_instructor';

/** Perfil Academia / Organizador: nome, endereço, ponto no mapa, modalidades e Instagram. */
function GymFields({ control }: { control: Control<RegisterValues> }) {
  const modalities = useModalities();
  const { location, ready } = useCurrentLocation();
  const { field: point } = useController({ control, name: 'location' });
  const [picked, setPicked] = useState(false);
  const setPoint = point.onChange;
  // Até a pessoa mexer no pino, o ponto acompanha o GPS
  const { lat, lng } = location;
  useEffect(() => {
    if (!picked) setPoint({ lat, lng });
  }, [picked, lat, lng, setPoint]);

  const field = (name: Field, label: string, extra?: object) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f, fieldState }) => (
        <TextField label={label} value={f.value} onChangeText={f.onChange} error={fieldState.error?.message} {...extra} />
      )}
    />
  );

  return (
    <>
      <Section title="Academia">{field('gym_name', 'Nome da Academia', { autoCapitalize: 'words' })}</Section>
      <Section title="Endereço">
        <View style={styles.row}>
          <View style={{ flex: 3 }}>{field('street', 'Rua')}</View>
          <View style={{ flex: 1 }}>{field('number', 'Número', { keyboardType: 'number-pad' })}</View>
        </View>
        {field('neighborhood', 'Bairro', { autoCapitalize: 'words' })}
        <View style={styles.row}>
          <View style={{ flex: 3 }}>{field('city', 'Cidade', { autoCapitalize: 'words' })}</View>
          <View style={{ flex: 1 }}>{field('state', 'UF', { autoCapitalize: 'characters', maxLength: 2 })}</View>
        </View>
        <LocationPicker
          value={point.value ?? null}
          fallback={location}
          ready={ready}
          onChange={(p: LatLng) => {
            setPicked(true);
            point.onChange(p);
          }}
        />
      </Section>

      <Section title="Modalidades oferecidas">
        <Controller
          control={control}
          name="modality_ids"
          render={({ field: f, fieldState }) => (
            <View style={{ gap: spacing.xs }}>
              {modalities.data ? (
                <ModalityChips modalities={modalities.data} selected={f.value ?? []} onChange={f.onChange} />
              ) : (
                <Loading />
              )}
              {fieldState.error ? <Text style={styles.error}>{fieldState.error.message}</Text> : null}
            </View>
          )}
        />
      </Section>

      <Section title="Open mat (opcional)">
        {field('head_instructor', 'Professor(a) responsável', { autoCapitalize: 'words', placeholder: 'Ex.: Prof. Ana Souza' })}
        <Text style={font.label}>Taxa de visitante</Text>
        <Controller
          control={control}
          name="visitor_fee"
          render={({ field: f }) => <VisitorFeePicker value={f.value ?? EMPTY_VISITOR_FEE} onChange={f.onChange} />}
        />
      </Section>

      <Section title="Contato">
        {field('instagram', 'Instagram da academia', {
          autoCapitalize: 'none',
          autoCorrect: false,
          placeholder: '@usuario',
        })}
        {field('whatsapp', 'WhatsApp de contato (opcional)', { keyboardType: 'phone-pad', placeholder: '(21) 99999-0000' })}
      </Section>
    </>
  );
}

/** Bloco do formulário: campos próximos entre si; entre blocos, respiro maior. */
function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  container: { padding: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.xxl },
  section: { gap: spacing.lg },
  submit: { gap: spacing.md },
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
