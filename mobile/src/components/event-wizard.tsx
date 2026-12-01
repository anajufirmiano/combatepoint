import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { useEquipment, useModalities } from '@/api/queries';
import type { AccessMode, Gym, PriceType, SkillLevel, TrainingType } from '@/api/types';
import { DateTimeField } from '@/components/date-time-field';
import { ModalityChips } from '@/components/modality-picker';
import { AccessTags, ModalityTag } from '@/components/tags';
import { Text } from '@/components/text';
import { Button, Card, Chip, Loading, SectionTitle, TextField } from '@/components/ui';
import { formatLongDate, formatTime } from '@/lib/dates';
import {
  DURATIONS,
  type EventForm,
  STEPS,
  WEEKDAYS,
  durationLabel,
  reaisToCents,
  validateStep,
  weekdayOf,
} from '@/lib/event-form';
import { LEVEL_LABEL, TRAINING_TYPE_LABEL, formatAddress } from '@/lib/format';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { colors, font, fonts, radius, spacing, tints } from '@/lib/theme';

export type WizardSubmit = (form: EventForm, publish: boolean) => Promise<void>;

/**
 * Assistente em 6 passos para criar ou editar um treino. Só cuida do
 * formulário: quem chama decide o que fazer ao salvar.
 */
export function EventWizard({
  gym,
  initial,
  mode,
  isDraft,
  onSubmit,
}: {
  gym: Gym;
  initial: EventForm;
  mode: 'create' | 'edit';
  isDraft?: boolean;
  onSubmit: WizardSubmit;
}) {
  const [form, setForm] = useState<EventForm>(initial);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const set = (patch: Partial<EventForm>) => setForm((f) => ({ ...f, ...patch }));
  const last = step === STEPS.length - 1;

  const next = () => {
    const problem = validateStep(step, form);
    setError(problem);
    if (!problem) setStep((s) => s + 1);
  };

  const submit = async (publish: boolean) => {
    for (let i = 0; i < STEPS.length - 1; i++) {
      const problem = validateStep(i, form);
      if (problem) {
        setStep(i);
        setError(problem);
        return;
      }
    }
    setError(null);
    setSaving(publish ? 'publish' : 'draft');
    try {
      await onSubmit(form, publish);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Steps step={step} onJump={(i) => i < step && setStep(i)} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {step === 0 ? <StepTraining form={form} set={set} /> : null}
        {step === 1 ? <StepWhen form={form} set={set} /> : null}
        {step === 2 ? <StepPlace form={form} set={set} gym={gym} /> : null}
        {step === 3 ? <StepAccess form={form} set={set} /> : null}
        {step === 4 ? <StepEquipment form={form} set={set} /> : null}
        {step === 5 ? <StepReview form={form} gym={gym} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.footer}>
        {step > 0 ? (
          <Button title="Voltar" variant="secondary" style={{ flex: 1 }} onPress={() => (setError(null), setStep(step - 1))} />
        ) : null}
        {!last ? (
          <Button title="Próximo" style={{ flex: 2 }} onPress={next} />
        ) : mode === 'create' ? (
          <>
            <Button title="Rascunho" variant="secondary" style={{ flex: 1 }} loading={saving === 'draft'} disabled={!!saving} onPress={() => submit(false)} />
            <Button title="Publicar" style={{ flex: 1.4 }} loading={saving === 'publish'} disabled={!!saving} onPress={() => submit(true)} />
          </>
        ) : (
          <>
            <Button title="Salvar" variant={isDraft ? 'secondary' : 'primary'} style={{ flex: 1.4 }} loading={saving === 'draft'} disabled={!!saving} onPress={() => submit(false)} />
            {isDraft ? (
              <Button title="Publicar" style={{ flex: 1.4 }} loading={saving === 'publish'} disabled={!!saving} onPress={() => submit(true)} />
            ) : null}
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

type StepProps = { form: EventForm; set: (patch: Partial<EventForm>) => void };

function Steps({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <View style={styles.steps}>
      <View style={styles.bar}>
        {STEPS.map((s, i) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={`Passo ${i + 1}: ${s}`}
            onPress={() => onJump(i)}
            style={[styles.segment, i <= step && { backgroundColor: colors.primary }]}
          />
        ))}
      </View>
      <Text style={styles.stepLabel}>
        {step + 1}/{STEPS.length} · {STEPS[step]}
      </Text>
    </View>
  );
}

function Options<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.wrap}>
      {(Object.keys(options) as T[]).map((k) => (
        <Chip key={k} label={options[k]} selected={value === k} onPress={() => onChange(k)} />
      ))}
    </View>
  );
}

function StepTraining({ form, set }: StepProps) {
  const modalities = useModalities();
  return (
    <>
      <TextField
        label="Nome do treino"
        placeholder="Ex.: Open Mat de sábado"
        value={form.title}
        onChangeText={(title) => set({ title })}
        maxLength={120}
      />
      <SectionTitle>Tipo</SectionTitle>
      <Options<TrainingType> options={TRAINING_TYPE_LABEL} value={form.training_type} onChange={(training_type) => set({ training_type })} />
      <SectionTitle>Modalidades</SectionTitle>
      {modalities.data ? (
        <ModalityChips modalities={modalities.data} selected={form.modality_ids} onChange={(modality_ids) => set({ modality_ids })} />
      ) : (
        <Loading />
      )}
      <SectionTitle>Nível</SectionTitle>
      <Options<SkillLevel> options={LEVEL_LABEL} value={form.level} onChange={(level) => set({ level })} />
      <TextField
        label="Descrição (opcional)"
        placeholder="Como funciona, rounds, troca de parceiros…"
        value={form.description}
        onChangeText={(description) => set({ description })}
        multiline
        maxLength={4000}
        style={styles.multiline}
      />
    </>
  );
}

function StepWhen({ form, set }: StepProps) {
  const today = new Date();
  const setStart = (start: Date) => {
    // Se só repetia no dia antigo, acompanha o novo dia
    const by_weekday =
      form.by_weekday.length === 1 && form.by_weekday[0] === weekdayOf(form.start) ? [weekdayOf(start)] : form.by_weekday;
    set({ start, by_weekday });
  };
  return (
    <>
      <View style={styles.row}>
        <DateTimeField
          label="Data"
          mode="date"
          value={form.start}
          minimumDate={today}
          onChange={(d) => {
            const s = new Date(d);
            s.setHours(form.start.getHours(), form.start.getMinutes(), 0, 0);
            setStart(s);
          }}
        />
        <DateTimeField
          label="Início"
          mode="time"
          value={form.start}
          onChange={(d) => {
            const s = new Date(form.start);
            s.setHours(d.getHours(), d.getMinutes(), 0, 0);
            setStart(s);
          }}
        />
      </View>
      <SectionTitle>Duração</SectionTitle>
      <View style={styles.wrap}>
        {DURATIONS.map((m) => (
          <Chip key={m} label={durationLabel(m)} selected={form.duration_minutes === m} onPress={() => set({ duration_minutes: m })} />
        ))}
      </View>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Repetir toda semana</Text>
          <Text style={font.caption}>As próximas datas aparecem sozinhas na agenda.</Text>
        </View>
        <Switch
          value={form.repeat}
          onValueChange={(repeat) => set({ repeat })}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.textPrimary}
        />
      </View>
      {form.repeat ? (
        <>
          <View style={styles.wrap}>
            {WEEKDAYS.map((w) => {
              const on = form.by_weekday.includes(w.value);
              return (
                <Chip
                  key={w.value}
                  label={w.label}
                  selected={on}
                  onPress={() =>
                    set({ by_weekday: on ? form.by_weekday.filter((x) => x !== w.value) : [...form.by_weekday, w.value] })
                  }
                />
              );
            })}
          </View>
          <View style={styles.switchRow}>
            <Text style={[styles.switchTitle, { flex: 1 }]}>Tem data para acabar</Text>
            <Switch
              value={!!form.until}
              onValueChange={(on) => {
                const until = new Date(form.start);
                until.setMonth(until.getMonth() + 3);
                set({ until: on ? until : null });
              }}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor={colors.textPrimary}
            />
          </View>
          {form.until ? (
            <DateTimeField label="Último dia" mode="date" value={form.until} minimumDate={form.start} onChange={(until) => set({ until })} />
          ) : null}
        </>
      ) : null}
    </>
  );
}

function StepPlace({ form, set, gym }: StepProps & { gym: Gym }) {
  const pin = form.location ?? gym.location;
  return (
    <>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Na própria academia</Text>
          <Text style={font.caption}>{formatAddress(gym)}</Text>
        </View>
        <Switch
          value={form.use_gym_location}
          onValueChange={(use_gym_location) => set({ use_gym_location, location: use_gym_location ? null : gym.location })}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.textPrimary}
        />
      </View>
      {!form.use_gym_location ? (
        <>
          <Text style={font.caption}>Arraste o pino ou toque no mapa para marcar o local do treino.</Text>
          <View style={styles.map}>
            <MapView
              style={StyleSheet.absoluteFill}
              userInterfaceStyle="dark"
              customMapStyle={DARK_MAP_STYLE}
              initialRegion={{ latitude: pin.lat, longitude: pin.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
              onPress={(e) => set({ location: { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude } })}>
              <Marker
                draggable
                pinColor={colors.primary}
                coordinate={{ latitude: pin.lat, longitude: pin.lng }}
                onDragEnd={(e) => set({ location: { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude } })}
              />
            </MapView>
          </View>
          <TextField
            label="Endereço que aparece no app"
            placeholder="Ex.: Praia de Copacabana, Posto 5"
            value={form.address_override}
            onChangeText={(address_override) => set({ address_override })}
          />
        </>
      ) : null}
    </>
  );
}

const ACCESS_LABEL: Record<AccessMode, string> = { open: 'Aberto', approval_required: 'Sob aprovação' };
const PRICE_LABEL: Record<PriceType, string> = { free: 'Grátis', day_use: 'Day use' };

function StepAccess({ form, set }: StepProps) {
  return (
    <>
      <SectionTitle>Quem pode ir</SectionTitle>
      <Options<AccessMode> options={ACCESS_LABEL} value={form.access_mode} onChange={(access_mode) => set({ access_mode })} />
      <Text style={font.caption}>
        {form.access_mode === 'open'
          ? 'Quem tocar em "Eu vou" já está confirmado.'
          : 'Cada atleta pede para participar e você aprova ou recusa.'}
      </Text>
      <SectionTitle>Valor</SectionTitle>
      <Options<PriceType> options={PRICE_LABEL} value={form.price_type} onChange={(price_type) => set({ price_type })} />
      {form.price_type === 'day_use' ? (
        <TextField label="Valor do day use (R$)" keyboardType="decimal-pad" placeholder="30" value={form.price} onChangeText={(price) => set({ price })} />
      ) : null}
      <TextField
        label="Vagas (opcional)"
        keyboardType="number-pad"
        placeholder="Sem limite"
        value={form.capacity}
        onChangeText={(capacity) => set({ capacity: capacity.replace(/\D/g, '') })}
      />
    </>
  );
}

function StepEquipment({ form, set }: StepProps) {
  const equipment = useEquipment();
  const stateOf = (id: number) => form.equipment.find((e) => e.equipment_id === id);
  // Toque alterna: não pedir → opcional → obrigatório → não pedir
  const cycle = (id: number) => {
    const cur = stateOf(id);
    const rest = form.equipment.filter((e) => e.equipment_id !== id);
    if (!cur) set({ equipment: [...rest, { equipment_id: id, is_required: false }] });
    else if (!cur.is_required) set({ equipment: [...rest, { equipment_id: id, is_required: true }] });
    else set({ equipment: rest });
  };
  return (
    <>
      <Text style={font.caption}>Toque uma vez para “opcional” e de novo para “obrigatório”.</Text>
      {equipment.data ? (
        <View style={{ gap: spacing.sm }}>
          {equipment.data.map((item) => {
            const cur = stateOf(item.id);
            const label = !cur ? 'Não pedir' : cur.is_required ? 'Obrigatório' : 'Opcional';
            const color = !cur ? colors.textSecondary : cur.is_required ? colors.accent : colors.primary;
            const bg = !cur ? colors.surface : cur.is_required ? tints.accent : tints.primary;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}: ${label}`}
                onPress={() => cycle(item.id)}
                style={[styles.equipment, { backgroundColor: bg, borderColor: cur ? color : colors.borderStrong }]}>
                <Text style={[font.body, { flex: 1 }]}>{item.name}</Text>
                <Text style={[styles.equipmentState, { color }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Loading />
      )}
      <TextField
        label="Regras de segurança (opcional)"
        placeholder="Ex.: sem chave de calcanhar para faixas coloridas"
        value={form.safety_notes}
        onChangeText={(safety_notes) => set({ safety_notes })}
        multiline
        maxLength={4000}
        style={styles.multiline}
      />
    </>
  );
}

function StepReview({ form, gym }: { form: EventForm; gym: Gym }) {
  const modalities = useModalities();
  const equipment = useEquipment();
  const selected = (modalities.data ?? []).filter((m) => form.modality_ids.includes(m.id));
  const end = new Date(form.start.getTime() + form.duration_minutes * 60_000);
  const days = WEEKDAYS.filter((w) => form.by_weekday.includes(w.value)).map((w) => w.label.toLowerCase());
  const eqName = (id: number) => equipment.data?.find((e) => e.id === id)?.name ?? '';
  return (
    <Card>
      <Text style={font.title}>{form.title || 'Sem nome'}</Text>
      <Text style={font.caption}>
        {TRAINING_TYPE_LABEL[form.training_type]} · {LEVEL_LABEL[form.level]}
      </Text>
      <View style={styles.wrap}>
        {selected.map((m) => (
          <ModalityTag key={m.id} modality={m} />
        ))}
        <AccessTags o={{ price_type: form.price_type, price_cents: reaisToCents(form.price), access_mode: form.access_mode }} />
      </View>
      <Review label="Quando">
        {formatLongDate(form.start.toISOString())}, {formatTime(form.start)} às {formatTime(end)}
        {form.repeat ? `\nRepete toda ${days.join(', ')}${form.until ? ` até ${formatLongDate(form.until.toISOString())}` : ''}` : ''}
      </Review>
      <Review label="Onde">
        {form.use_gym_location ? formatAddress(gym) : form.address_override || 'Ponto marcado no mapa'}
      </Review>
      <Review label="Vagas">{form.capacity ? form.capacity : 'Sem limite'}</Review>
      {form.equipment.length ? (
        <Review label="Equipamentos">
          {form.equipment.map((e) => `${eqName(e.equipment_id)}${e.is_required ? ' (obrigatório)' : ''}`).join(', ')}
        </Review>
      ) : null}
    </Card>
  );
}

function Review({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 2, marginTop: spacing.xs }}>
      <Text style={font.label}>{label}</Text>
      <Text style={font.body}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  steps: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  bar: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, backgroundColor: colors.border },
  stepLabel: { fontFamily: fonts.displaySemi, color: colors.textSecondary, fontSize: 13, letterSpacing: 0.4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchTitle: { fontFamily: fonts.bodySemi, color: colors.textPrimary, fontSize: 15 },
  error: { color: colors.accent },
  map: { height: 240, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    paddingTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontFamily: fonts.body,
  },
  equipment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  equipmentState: { fontFamily: fonts.bodyBold, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
