import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { type Control, Controller, useController, useForm, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/api/client';
import { useModalities } from '@/api/queries';
import type { LatLng } from '@/api/types';
import { BirthDateField, GraduationPicker, ModalitySelect, SexPicker } from '@/components/athlete-fields';
import { VisitorFeePicker } from '@/components/gym/visitor-fee';
import { HomeGymPicker } from '@/components/gym-picker';
import { ConsentCheck, GUARDIAN_CHECK_LABEL, TERMS_CHECK_LABEL, TermsLabel } from '@/components/consent';
import { Icon, type IconName } from '@/components/icon';
import { LocationPicker } from '@/components/location-picker';
import { ModalityChips } from '@/components/modality-picker';
import { Text } from '@/components/text';
import { Button, Loading, SectionTitle, TextField, TextLink } from '@/components/ui';
import { FALLBACK_LOCATION, useCurrentLocation } from '@/hooks/use-location';
import { isMinor, type RegisterValues, registerBody, registerSchema } from '@/lib/auth-forms';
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
      modality_id: null,
      graduation: { rank_id: null, degree: null },
      email: '',
      password: '',
      confirm: '',
      accept_terms: false,
      guardian_consent: false,
    },
  });
  const role = useWatch({ control, name: 'role' });
  const birth = useWatch({ control, name: 'birth' });
  const minor = role === 'athlete' && isMinor(birth);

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
        {role === 'athlete' ? (
          <AthleteFields control={control} />
        ) : (
          <GymFields control={control} />
        )}
        {role === 'gym' ? <SectionTitle>Acesso</SectionTitle> : null}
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
        {minor ? (
          <Controller
            control={control}
            name="guardian_consent"
            render={({ field, fieldState }) => (
              <ConsentCheck
                checked={!!field.value}
                onChange={field.onChange}
                label={GUARDIAN_CHECK_LABEL}
                error={fieldState.error?.message}>
                <Text style={font.body}>
                  Menor de 18 anos: sou o responsável legal ou tenho a autorização dele para este cadastro.
                </Text>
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

/**
 * Perfil Atleta, nesta ordem: nome, nascimento (idade calculada), sexo,
 * modalidade, graduação da modalidade para a idade e academia que frequenta.
 */
function AthleteFields({ control }: { control: Control<RegisterValues> }) {
  const modalities = useModalities();
  const birth = useWatch({ control, name: 'birth' });
  const modalityId = useWatch({ control, name: 'modality_id' });
  const { field: graduation, fieldState: graduationState } = useController({ control, name: 'graduation' });
  const age = ageFromText(birth);
  const options = modalities.data ? athleteModalities(modalities.data) : [];
  const modality = options.find((m) => m.id === modalityId);
  // Se a idade mudar, some a faixa que não vale mais para ela
  const current = graduation.value ?? { rank_id: null, degree: null };
  const valid = modality ? keepValidGraduation(modality, age, current) : current;
  const setGraduation = graduation.onChange;
  useEffect(() => {
    if (valid.rank_id !== current.rank_id || valid.degree !== current.degree) setGraduation(valid);
  }, [valid.rank_id, valid.degree, current.rank_id, current.degree, setGraduation, valid]);

  return (
    <>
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
      {modalities.data ? (
        <Controller
          control={control}
          name="modality_id"
          render={({ field, fieldState }) => (
            <ModalitySelect
              modalities={options}
              value={field.value}
              onChange={(id) => {
                field.onChange(id);
                if (id !== field.value) setGraduation({ rank_id: null, degree: null });
              }}
              error={fieldState.error?.message}
            />
          )}
        />
      ) : (
        <Loading />
      )}
      {modality ? (
        <GraduationPicker
          modality={modality}
          age={age}
          value={valid}
          onChange={setGraduation}
          error={graduationState.error?.message}
        />
      ) : null}
      <Controller
        control={control}
        name="home_gym"
        render={({ field }) => <HomeGymPicker value={field.value} onChange={field.onChange} />}
      />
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
      {field('gym_name', 'Nome da Academia', { autoCapitalize: 'words' })}
      <SectionTitle>Endereço</SectionTitle>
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

      <SectionTitle>Modalidades oferecidas</SectionTitle>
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

      <SectionTitle>Open mat (opcional)</SectionTitle>
      {field('head_instructor', 'Professor(a) responsável', { autoCapitalize: 'words', placeholder: 'Ex.: Prof. Ana Souza' })}
      <Text style={font.label}>Taxa de visitante</Text>
      <Controller
        control={control}
        name="visitor_fee"
        render={({ field: f }) => <VisitorFeePicker value={f.value ?? EMPTY_VISITOR_FEE} onChange={f.onChange} />}
      />

      <SectionTitle>Contato</SectionTitle>
      {field('instagram', 'Instagram da academia', {
        autoCapitalize: 'none',
        autoCorrect: false,
        placeholder: '@usuario',
      })}
      {field('whatsapp', 'WhatsApp de contato (opcional)', { keyboardType: 'phone-pad', placeholder: '(21) 99999-0000' })}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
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
