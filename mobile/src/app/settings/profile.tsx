import { zodResolver } from '@hookform/resolvers/zod';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { errorMessage } from '@/api/client';
import { useAthleteProfile, useModalities, useSaveAthleteProfile } from '@/api/queries';
import type { AthleteProfile, LatLng, Modality } from '@/api/types';
import { AvatarPicker } from '@/components/avatar-picker';
import { BirthDateField, SexPicker } from '@/components/athlete-fields';
import { type AthleteModalityValue, AthleteModalityPicker, missingGraduation } from '@/components/modality-picker';
import { Text } from '@/components/text';
import { Button, ErrorState, Loading, SectionTitle, TextField } from '@/components/ui';
import { parseDecimal } from '@/lib/forms';
import { type Sex, ageFromText, formatBirthDate, keepValidGraduation, parseBirthDate } from '@/lib/grading';
import { colors, font, spacing } from '@/lib/theme';

const schema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome'),
  birth: z.string().refine((v) => ageFromText(v) != null, 'Data inválida (DD/MM/AAAA)'),
  sex: z.enum(['male', 'female'], { message: 'Escolha o sexo' }),
  city: z.string().trim().optional(),
  neighborhood: z.string().trim().optional(),
  bio: z.string().trim().max(1000, 'Até 1000 caracteres').optional(),
  weight: z
    .string()
    .optional()
    .refine((v) => {
      if (!v?.trim()) return true;
      const n = parseDecimal(v);
      return n != null && n >= 30 && n <= 250;
    }, 'Peso entre 30 e 250 kg'),
});
type Values = z.infer<typeof schema>;
const blankToNull = (v?: string) => (v && v.trim() ? v.trim() : null);

export default function EditAthleteProfile() {
  const profile = useAthleteProfile();
  const modalities = useModalities();
  if (profile.isPending || modalities.isPending) return <Loading />;
  if (profile.isError) return <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />;
  if (modalities.isError) return <ErrorState message={errorMessage(modalities.error)} onRetry={() => modalities.refetch()} />;
  return <Form profile={profile.data} modalities={modalities.data} />;
}

function Form({ profile, modalities }: { profile: AthleteProfile; modalities: Modality[] }) {
  const router = useRouter();
  const save = useSaveAthleteProfile();
  const [avatar, setAvatar] = useState({ id: profile.avatar_id ?? null, uri: profile.avatar_url ?? null });
  const [home, setHome] = useState<LatLng | null>(profile.home_location);
  const [selected, setSelected] = useState<AthleteModalityValue[]>(
    profile.modalities.map((m) => ({
      modality_id: m.modality.id,
      rank_id: m.rank?.id ?? null,
      degree: m.degree ?? null,
      experience_months: m.experience_months ?? null,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: profile.full_name,
      birth: formatBirthDate(profile.birth_date),
      sex: (profile.sex ?? undefined) as Sex | undefined,
      city: profile.city ?? '',
      neighborhood: profile.neighborhood ?? '',
      bio: profile.bio ?? '',
      weight: profile.approx_weight_kg ? String(Number(profile.approx_weight_kg)).replace('.', ',') : '',
    },
  });
  const birth = useWatch({ control, name: 'birth' });

  const updateLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Sem acesso à localização', 'Libere nas configurações do aparelho.');
      return;
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setHome({ lat: pos.coords.latitude, lng: pos.coords.longitude });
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
      await save.mutateAsync({
        full_name: v.full_name.trim(),
        birth_date: parseBirthDate(v.birth)!,
        sex: v.sex,
        city: blankToNull(v.city),
        neighborhood: blankToNull(v.neighborhood),
        bio: blankToNull(v.bio),
        approx_weight_kg: v.weight?.trim() ? parseDecimal(v.weight) : null,
        home_location: home,
        avatar_id: avatar.id,
        modalities: valid,
      });
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <AvatarPicker
          purpose="avatar"
          uri={avatar.uri}
          fallback={profile.full_name}
          onChange={(id, uri) => setAvatar({ id, uri })}
        />
        <Controller
          control={control}
          name="full_name"
          render={({ field, fieldState }) => (
            <TextField label="Nome completo" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
          )}
        />
        <Controller
          control={control}
          name="birth"
          render={({ field, fieldState }) => (
            <BirthDateField value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
          )}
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
        <Text style={font.caption}>Seu peso só aparece para as academias, para montar os pares de sparring.</Text>
        <Controller
          control={control}
          name="bio"
          render={({ field, fieldState }) => (
            <TextField
              label="Sobre você (opcional)"
              multiline
              placeholder="Ex.: faixa azul, treino há 3 anos, curto mais jogo de guarda"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
              style={styles.multiline}
            />
          )}
        />

        <SectionTitle>Modalidades e graduações</SectionTitle>
        <AthleteModalityPicker modalities={modalities} value={selected} onChange={setSelected} age={ageFromText(birth)} />

        <SectionTitle>Localização</SectionTitle>
        <Text style={font.caption}>
          {home ? 'Usada para mostrar treinos perto de você. Só você vê.' : 'Sem localização salva: o mapa abre no Rio.'}
        </Text>
        <Button title={home ? 'Atualizar para onde estou agora' : 'Usar minha localização'} variant="secondary" onPress={updateLocation} />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Salvar" onPress={() => onSubmit()} loading={save.isPending} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  row: { flexDirection: 'row', gap: spacing.md },
  error: { color: colors.accent },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
});
