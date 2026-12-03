import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { z } from 'zod';

import { errorMessage } from '@/api/client';
import { useModalities, useMyGyms, useUpdateGym } from '@/api/queries';
import type { Gym, LatLng, Modality } from '@/api/types';
import { AvatarPicker } from '@/components/avatar-picker';
import { CoverPicker } from '@/components/cover-picker';
import { VisitorFeePicker } from '@/components/gym/visitor-fee';
import { ModalityChips } from '@/components/modality-picker';
import { Text } from '@/components/text';
import { Button, ErrorState, Loading, SectionTitle, TextField } from '@/components/ui';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { feeAmountError, feeFromGym, feeToBody } from '@/lib/visitor-fee';
import { colors, font, radius, spacing } from '@/lib/theme';

const optional = z.string().trim().optional();
const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da academia'),
  description: z.string().trim().max(2000, 'Até 2000 caracteres').optional(),
  street: optional,
  number: optional,
  complement: optional,
  neighborhood: optional,
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().trim().length(2, 'UF com 2 letras'),
  postal_code: optional,
  phone: optional,
  whatsapp: optional,
  email: z.union([z.literal(''), z.string().trim().email('E-mail inválido')]).optional(),
  instagram: optional,
  website: optional,
  house_rules: z.string().trim().max(4000, 'Até 4000 caracteres').optional(),
  head_instructor: z.string().trim().max(120, 'Até 120 caracteres').optional(),
});
type Values = z.infer<typeof schema>;
const blankToNull = (v?: string) => (v && v.trim() ? v.trim() : null);

export default function EditGym() {
  const gyms = useMyGyms();
  const modalities = useModalities();
  if (gyms.isPending || modalities.isPending) return <Loading />;
  if (gyms.isError) return <ErrorState message={errorMessage(gyms.error)} onRetry={() => gyms.refetch()} />;
  if (modalities.isError) return <ErrorState message={errorMessage(modalities.error)} onRetry={() => modalities.refetch()} />;
  const gym = gyms.data[0];
  if (!gym) return <ErrorState message="Academia não encontrada." />;
  return <Form gym={gym} modalities={modalities.data} />;
}

function Form({ gym, modalities }: { gym: Gym; modalities: Modality[] }) {
  const router = useRouter();
  const save = useUpdateGym(gym.id);
  // undefined = logo não mudou (o PATCH não mexe nele)
  const [logo, setLogo] = useState<{ id: string | null | undefined; uri: string | null }>({ id: undefined, uri: gym.logo_url ?? null });
  const [cover, setCover] = useState<{ id: string | null | undefined; uri: string | null }>({ id: undefined, uri: gym.cover_url ?? null });
  const [pin, setPin] = useState<LatLng>(gym.location);
  const [modalityIds, setModalityIds] = useState<number[]>(gym.modalities.map((m) => m.id));
  const [fee, setFee] = useState(() => feeFromGym(gym));
  const [error, setError] = useState<string | null>(null);
  const s = (v?: string | null) => v ?? '';
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: gym.name,
      description: s(gym.description),
      street: s(gym.street),
      number: s(gym.number),
      complement: s(gym.complement),
      neighborhood: s(gym.neighborhood),
      city: gym.city,
      state: gym.state,
      postal_code: s(gym.postal_code),
      phone: s(gym.phone),
      whatsapp: s(gym.whatsapp),
      email: s(gym.email),
      instagram: gym.instagram ? `@${gym.instagram}` : '',
      website: s(gym.website),
      house_rules: s(gym.house_rules),
      head_instructor: s(gym.head_instructor),
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    if (!modalityIds.length) {
      setError('Escolha pelo menos uma modalidade.');
      return;
    }
    const feeError = feeAmountError(fee);
    if (feeError) {
      setError(feeError);
      return;
    }
    setError(null);
    try {
      await save.mutateAsync({
        name: v.name.trim(),
        description: blankToNull(v.description),
        street: blankToNull(v.street),
        number: blankToNull(v.number),
        complement: blankToNull(v.complement),
        neighborhood: blankToNull(v.neighborhood),
        city: v.city.trim(),
        state: v.state.trim().toUpperCase(),
        postal_code: blankToNull(v.postal_code),
        phone: blankToNull(v.phone),
        whatsapp: blankToNull(v.whatsapp),
        email: blankToNull(v.email),
        instagram: blankToNull(v.instagram?.replace(/^@/, '')),
        website: blankToNull(v.website),
        house_rules: blankToNull(v.house_rules),
        head_instructor: blankToNull(v.head_instructor),
        ...feeToBody(fee),
        location: pin,
        modality_ids: modalityIds,
        ...(logo.id !== undefined ? { logo_id: logo.id } : {}),
        ...(cover.id !== undefined ? { cover_id: cover.id } : {}),
      });
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const field = (name: keyof Values, label: string, extra?: object) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f, fieldState }) => (
        <TextField label={label} value={f.value} onChangeText={f.onChange} error={fieldState.error?.message} {...extra} />
      )}
    />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <CoverPicker uri={cover.uri} onChange={(id, uri) => setCover({ id, uri })} />
        <AvatarPicker purpose="gym_logo" uri={logo.uri} fallback={gym.name} onChange={(id, uri) => setLogo({ id, uri })} />
        {field('name', 'Nome da academia')}
        {field('description', 'Sobre a academia', {
          multiline: true,
          placeholder: 'Equipe, professores, estrutura do tatame…',
          style: styles.multiline,
        })}

        <SectionTitle>Endereço</SectionTitle>
        <View style={styles.row}>
          <View style={{ flex: 3 }}>{field('street', 'Rua')}</View>
          <View style={{ flex: 1 }}>{field('number', 'Número')}</View>
        </View>
        {field('complement', 'Complemento')}
        {field('neighborhood', 'Bairro')}
        <View style={styles.row}>
          <View style={{ flex: 3 }}>{field('city', 'Cidade')}</View>
          <View style={{ flex: 1 }}>{field('state', 'UF', { autoCapitalize: 'characters', maxLength: 2 })}</View>
        </View>
        {field('postal_code', 'CEP', { keyboardType: 'number-pad' })}

        <SectionTitle>Posição no mapa</SectionTitle>
        <Text style={font.caption}>Arraste o pino até a porta da academia. O check-in por QR usa este ponto.</Text>
        <View style={styles.map}>
          <MapView
            style={StyleSheet.absoluteFill}
            userInterfaceStyle="dark"
            customMapStyle={DARK_MAP_STYLE}
            initialRegion={{ latitude: pin.lat, longitude: pin.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
            onPress={(e) => setPin({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}>
            <Marker
              draggable
              pinColor={colors.primary}
              coordinate={{ latitude: pin.lat, longitude: pin.lng }}
              onDragEnd={(e) => setPin({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
            />
          </MapView>
        </View>

        <SectionTitle>Modalidades</SectionTitle>
        <ModalityChips modalities={modalities} selected={modalityIds} onChange={setModalityIds} />

        <SectionTitle>Open mat</SectionTitle>
        {field('head_instructor', 'Professor(a) responsável', { autoComplete: 'name', placeholder: 'Ex.: Prof. Ana Souza' })}
        <Text style={font.label}>Taxa de visitante</Text>
        <VisitorFeePicker value={fee} onChange={setFee} />

        <SectionTitle>Contato e redes</SectionTitle>
        {field('whatsapp', 'WhatsApp de contato', { keyboardType: 'phone-pad', placeholder: '(21) 99999-0000' })}
        {field('phone', 'Telefone', { keyboardType: 'phone-pad' })}
        {field('instagram', 'Instagram', { autoCapitalize: 'none', placeholder: '@academia' })}
        {field('email', 'E-mail', { autoCapitalize: 'none', keyboardType: 'email-address' })}
        {field('website', 'Site', { autoCapitalize: 'none', keyboardType: 'url' })}

        <SectionTitle>Regras gerais</SectionTitle>
        {field('house_rules', 'Regras da casa', {
          multiline: true,
          placeholder: 'Ex.: unhas cortadas, kimono limpo, chegar 10 min antes',
          style: styles.multiline,
        })}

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
  map: { height: 220, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
