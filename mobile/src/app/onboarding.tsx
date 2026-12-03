import { zodResolver } from '@hookform/resolvers/zod';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { api, errorMessage, unwrap } from '@/api/client';
import { useModalities } from '@/api/queries';
import type { LatLng } from '@/api/types';
import {
  type AthleteModalityValue,
  AthleteModalityPicker,
  ModalityChips,
  missingGraduation,
} from '@/components/modality-picker';
import { BirthDateField, SexPicker } from '@/components/athlete-fields';
import { LocationPicker } from '@/components/location-picker';
import { Button, ErrorState, Loading, SectionTitle, TextField } from '@/components/ui';
import { instagramSchema, normalizeInstagram } from '@/lib/auth-forms';
import { parseDecimal } from '@/lib/forms';
import { ageFromText, keepValidGraduation, parseBirthDate } from '@/lib/grading';
import { colors, font, radius, spacing } from '@/lib/theme';
import { useCurrentLocation } from '@/hooks/use-location';
import { useSession } from '@/stores/session';

const optional = z.string().trim().optional();
const blankToNull = (v?: string) => (v && v.trim() ? v.trim() : null);

async function finish() {
  const me = await unwrap(api.GET('/api/v1/me'));
  useSession.getState().setUser(me);
}

export default function Onboarding() {
  const role = useSession((s) => s.user?.role);
  const signOut = useSession((s) => s.signOut);
  const modalities = useModalities();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {modalities.isPending ? (
          <Loading />
        ) : modalities.isError ? (
          <ErrorState message={errorMessage(modalities.error)} onRetry={() => modalities.refetch()} />
        ) : role === 'gym' ? (
          <GymForm modalities={modalities.data} />
        ) : (
          <AthleteForm modalities={modalities.data} />
        )}
        <Button title="Sair" variant="ghost" onPress={() => signOut()} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type ModalityList = NonNullable<ReturnType<typeof useModalities>['data']>;

// ---------------------------------------------------------------- atleta

const athleteSchema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome'),
  city: optional,
  neighborhood: optional,
  birth: z.string().refine((v) => ageFromText(v) != null, 'Data inválida (DD/MM/AAAA)'),
  sex: z.enum(['male', 'female'], { message: 'Escolha o sexo' }),
  weight: z
    .string()
    .optional()
    .refine((v) => {
      if (!v?.trim()) return true;
      const n = parseDecimal(v);
      return n != null && n >= 30 && n <= 250;
    }, 'Peso entre 30 e 250 kg'),
});
type AthleteValues = z.infer<typeof athleteSchema>;

function AthleteForm({ modalities }: { modalities: ModalityList }) {
  const [selected, setSelected] = useState<AthleteModalityValue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [home, setHome] = useState<LatLng | null>(null);
  const signupName = useSession((s) => s.user?.full_name ?? '');
  const { control, handleSubmit, formState } = useForm<AthleteValues>({
    resolver: zodResolver(athleteSchema),
    defaultValues: {
      full_name: signupName,
      city: '',
      neighborhood: '',
      weight: '',
      birth: '',
    },
  });
  const birth = useWatch({ control, name: 'birth' });

  const askLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setError('Sem a localização, o mapa abre no Rio. Você pode liberar depois nos ajustes.');
      return;
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setHome({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    setError(null);
  };

  const onSubmit = handleSubmit(async (v) => {
    if (!selected.length) {
      setError('Escolha pelo menos uma modalidade.');
      return;
    }
    const age = ageFromText(v.birth);
    const valid = selected.map((sel) => {
      const m = modalities.find((x) => x.id === sel.modality_id);
      return m && m.ranks.length ? keepValidGraduation(m, age, sel) : sel;
    });
    const missing = missingGraduation(modalities, valid);
    if (missing) {
      setSelected(valid);
      setError(missing);
      return;
    }
    setError(null);
    try {
      await unwrap(
        api.PUT('/api/v1/me/athlete-profile', {
          body: {
            full_name: v.full_name.trim(),
            city: blankToNull(v.city),
            neighborhood: blankToNull(v.neighborhood),
            approx_weight_kg: v.weight?.trim() ? parseDecimal(v.weight) : null,
            birth_date: parseBirthDate(v.birth)!,
            sex: v.sex,
            home_location: home,
            modalities: valid,
          },
        }),
      );
      await finish();
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={font.title}>Seu perfil de atleta</Text>
      <Text style={font.caption}>As academias veem isso quando você confirma presença.</Text>

      <Controller
        control={control}
        name="full_name"
        render={({ field, fieldState }) => (
          <TextField label="Nome completo" value={field.value} onChangeText={field.onChange} autoComplete="name" error={fieldState.error?.message} />
        )}
      />
      <Controller
        control={control}
        name="birth"
        render={({ field, fieldState }) => <BirthDateField value={field.value} onChange={field.onChange} error={fieldState.error?.message} />}
      />
      <Controller
        control={control}
        name="sex"
        render={({ field, fieldState }) => <SexPicker value={field.value} onChange={field.onChange} error={fieldState.error?.message} />}
      />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Controller
            control={control}
            name="city"
            render={({ field }) => <TextField label="Cidade" value={field.value} onChangeText={field.onChange} />}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Controller
            control={control}
            name="neighborhood"
            render={({ field }) => <TextField label="Bairro" value={field.value} onChangeText={field.onChange} />}
          />
        </View>
      </View>
      <Controller
        control={control}
        name="weight"
        render={({ field, fieldState }) => (
          <TextField
            label="Peso aproximado (kg, opcional)"
            keyboardType="decimal-pad"
            value={field.value}
            onChangeText={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />

      <SectionTitle>Modalidades</SectionTitle>
      <AthleteModalityPicker modalities={modalities} value={selected} onChange={setSelected} age={ageFromText(birth)} />

      <SectionTitle>Localização</SectionTitle>
      {home ? (
        <Text style={font.caption}>Localização salva. Vamos mostrar os treinos perto de você.</Text>
      ) : (
        <Button title="Usar minha localização" variant="secondary" onPress={askLocation} />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title="Concluir" onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </ScrollView>
  );
}

// ---------------------------------------------------------------- academia

const gymSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da academia'),
  street: optional,
  number: optional,
  neighborhood: optional,
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().trim().length(2, 'UF com 2 letras'),
  postal_code: optional,
  whatsapp: optional,
  instagram: instagramSchema,
  house_rules: optional,
});
type GymValues = z.infer<typeof gymSchema>;

function GymForm({ modalities }: { modalities: ModalityList }) {
  const { location, ready } = useCurrentLocation();
  const [pin, setPin] = useState<LatLng | null>(null);
  const [modalityIds, setModalityIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<GymValues>({
    resolver: zodResolver(gymSchema),
    defaultValues: {
      name: '',
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      state: '',
      postal_code: '',
      whatsapp: '',
      instagram: '',
      house_rules: '',
    },
  });
  const position = pin ?? location;

  const onSubmit = handleSubmit(async (v) => {
    if (!modalityIds.length) {
      setError('Escolha pelo menos uma modalidade.');
      return;
    }
    setError(null);
    try {
      await unwrap(
        api.POST('/api/v1/gyms', {
          body: {
            name: v.name.trim(),
            street: blankToNull(v.street),
            number: blankToNull(v.number),
            neighborhood: blankToNull(v.neighborhood),
            city: v.city.trim(),
            state: v.state.trim().toUpperCase(),
            postal_code: blankToNull(v.postal_code),
            whatsapp: blankToNull(v.whatsapp),
            instagram: normalizeInstagram(v.instagram),
            house_rules: blankToNull(v.house_rules),
            location: position,
            modality_ids: modalityIds,
          },
        }),
      );
      await finish();
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const field = (name: keyof GymValues, label: string, extra?: object) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f, fieldState }) => (
        <TextField label={label} value={f.value} onChangeText={f.onChange} error={fieldState.error?.message} {...extra} />
      )}
    />
  );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={font.title}>Sua academia</Text>
      <Text style={font.caption}>É assim que os atletas vão encontrar vocês no mapa.</Text>

      {field('name', 'Nome da academia')}
      <View style={styles.row}>
        <View style={{ flex: 3 }}>{field('street', 'Rua')}</View>
        <View style={{ flex: 1 }}>{field('number', 'Número')}</View>
      </View>
      {field('neighborhood', 'Bairro')}
      <View style={styles.row}>
        <View style={{ flex: 3 }}>{field('city', 'Cidade')}</View>
        <View style={{ flex: 1 }}>{field('state', 'UF', { autoCapitalize: 'characters', maxLength: 2 })}</View>
      </View>
      {field('postal_code', 'CEP', { keyboardType: 'number-pad' })}

      <SectionTitle>Posição no mapa</SectionTitle>
      <LocationPicker value={pin} fallback={location} ready={ready} onChange={setPin} />

      <SectionTitle>Modalidades</SectionTitle>
      <ModalityChips modalities={modalities} selected={modalityIds} onChange={setModalityIds} />

      <SectionTitle>Contato e regras</SectionTitle>
      {field('whatsapp', 'WhatsApp', { keyboardType: 'phone-pad' })}
      {field('instagram', 'Instagram', { autoCapitalize: 'none', placeholder: '@usuario' })}
      {field('house_rules', 'Regras da casa', {
        multiline: true,
        placeholder: 'Ex.: unhas cortadas, kimono limpo, chegar 10 min antes',
        style: styles.multiline,
      })}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title="Cadastrar academia" onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
  error: { color: colors.accent },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
});
