import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import MapView, { type LatLng, Marker } from '@/components/map';

import { useEquipment, useModalities } from '@/api/queries';
import type { AccessMode, Gym, PriceType, SkillLevel, TrainingType, Weekday } from '@/api/types';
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

type Saving = 'draft' | 'publish' | null;

/** Primeiro passo com problema, ou null se o formulário pode ser enviado. */
function firstInvalidStep(form: EventForm, original?: EventForm): { step: number; problem: string } | null {
  for (let step = 0; step < STEPS.length - 1; step++) {
    const problem = validateStep(step, form, undefined, original);
    if (problem) return { step, problem };
  }
  return null;
}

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
  const [saving, setSaving] = useState<Saving>(null);
  const set = (patch: Partial<EventForm>) => setForm((f) => ({ ...f, ...patch }));

  const original = mode === 'edit' ? initial : undefined;

  const next = () => {
    const problem = validateStep(step, form, undefined, original);
    setError(problem);
    if (!problem) setStep((s) => s + 1);
  };

  const back = () => {
    setError(null);
    setStep(step - 1);
  };

  const submit = async (publish: boolean) => {
    const invalid = firstInvalidStep(form, original);
    if (invalid) {
      setStep(invalid.step);
      setError(invalid.problem);
      return;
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
      <Footer step={step} mode={mode} isDraft={isDraft} saving={saving} onBack={back} onNext={next} onSubmit={submit} />
    </KeyboardAvoidingView>
  );
}

function Footer({
  step,
  mode,
  isDraft,
  saving,
  onBack,
  onNext,
  onSubmit,
}: {
  step: number;
  mode: 'create' | 'edit';
  isDraft?: boolean;
  saving: Saving;
  onBack: () => void;
  onNext: () => void;
  onSubmit: (publish: boolean) => Promise<void>;
}) {
  const isLast = step === STEPS.length - 1;
  const creating = mode === 'create';
  const canPublish = creating || isDraft;
  return (
    <View style={styles.footer}>
      {step > 0 ? <Button title="Voltar" variant="secondary" style={{ flex: 1 }} onPress={onBack} /> : null}
      {!isLast ? <Button title="Próximo" style={{ flex: 2 }} onPress={onNext} /> : null}
      {isLast ? (
        <Button
          title={creating ? 'Rascunho' : 'Salvar'}
          variant={canPublish ? 'secondary' : 'primary'}
          style={{ flex: creating ? 1 : 1.4 }}
          loading={saving === 'draft'}
          disabled={!!saving}
          onPress={() => onSubmit(false)}
        />
      ) : null}
      {isLast && canPublish ? (
        <Button
          title="Publicar"
          style={{ flex: 1.4 }}
          loading={saving === 'publish'}
          disabled={!!saving}
          onPress={() => onSubmit(true)}
        />
      ) : null}
    </View>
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

/** Linha com título, legenda opcional e interruptor. */
function ToggleRow({
  title,
  caption,
  value,
  onValueChange,
}: {
  title: string;
  caption?: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      {caption === undefined ? (
        <Text style={[styles.switchTitle, { flex: 1 }]}>{title}</Text>
      ) : (
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>{title}</Text>
          <Text style={font.caption}>{caption}</Text>
        </View>
      )}
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.textPrimary}
      />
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

/** Dia de `date` com a hora e os minutos de `time`. */
function withTime(date: Date, time: Date): Date {
  const result = new Date(date);
  result.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return result;
}

/** Sugestão de fim da repetição: três meses depois do início. */
function defaultUntil(start: Date): Date {
  const until = new Date(start);
  until.setMonth(until.getMonth() + 3);
  return until;
}

function StepWhen({ form, set }: StepProps) {
  const today = new Date();
  const setStart = (start: Date) => {
    // Se só repetia no dia antigo, acompanha o novo dia
    const onlyOldDay = form.by_weekday.length === 1 && form.by_weekday[0] === weekdayOf(form.start);
    set({ start, by_weekday: onlyOldDay ? [weekdayOf(start)] : form.by_weekday });
  };
  const changeDate = (date: Date) => setStart(withTime(date, form.start));
  const changeTime = (time: Date) => setStart(withTime(form.start, time));
  const toggleWeekday = (day: Weekday) =>
    set({
      by_weekday: form.by_weekday.includes(day) ? form.by_weekday.filter((d) => d !== day) : [...form.by_weekday, day],
    });
  const toggleUntil = (on: boolean) => set({ until: on ? defaultUntil(form.start) : null });

  return (
    <>
      <View style={styles.row}>
        <DateTimeField label="Data" mode="date" value={form.start} minimumDate={today} onChange={changeDate} />
        <DateTimeField label="Início" mode="time" value={form.start} onChange={changeTime} />
      </View>
      <SectionTitle>Duração</SectionTitle>
      <View style={styles.wrap}>
        {DURATIONS.map((m) => (
          <Chip key={m} label={durationLabel(m)} selected={form.duration_minutes === m} onPress={() => set({ duration_minutes: m })} />
        ))}
      </View>
      <ToggleRow
        title="Repetir toda semana"
        caption="As próximas datas aparecem sozinhas na agenda."
        value={form.repeat}
        onValueChange={(repeat) => set({ repeat })}
      />
      {form.repeat ? (
        <>
          <View style={styles.wrap}>
            {WEEKDAYS.map((w) => (
              <Chip
                key={w.value}
                label={w.label}
                selected={form.by_weekday.includes(w.value)}
                onPress={() => toggleWeekday(w.value)}
              />
            ))}
          </View>
          <ToggleRow title="Tem data para acabar" value={!!form.until} onValueChange={toggleUntil} />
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
  const coordinate = { latitude: pin.lat, longitude: pin.lng };
  const movePin = (e: { nativeEvent: { coordinate: LatLng } }) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    set({ location: { lat: latitude, lng: longitude } });
  };
  return (
    <>
      <ToggleRow
        title="Na própria academia"
        caption={formatAddress(gym)}
        value={form.use_gym_location}
        onValueChange={(use_gym_location) => set({ use_gym_location, location: use_gym_location ? null : gym.location })}
      />
      {!form.use_gym_location ? (
        <>
          <Text style={font.caption}>Arraste o pino ou toque no mapa para marcar o local do treino.</Text>
          <View style={styles.map}>
            <MapView
              style={StyleSheet.absoluteFill}
              userInterfaceStyle="dark"
              customMapStyle={DARK_MAP_STYLE}
              initialRegion={{ ...coordinate, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
              onPress={movePin}>
              <Marker draggable pinColor={colors.primary} coordinate={coordinate} onDragEnd={movePin} />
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

type EquipmentState = 'off' | 'optional' | 'required';

const EQUIPMENT_LOOK: Record<EquipmentState, { label: string; color: string; border: string; background: string }> = {
  off: { label: 'Não pedir', color: colors.textSecondary, border: colors.borderStrong, background: colors.surface },
  optional: { label: 'Opcional', color: colors.primary, border: colors.primary, background: tints.primary },
  required: { label: 'Obrigatório', color: colors.accent, border: colors.accent, background: tints.accent },
};

function equipmentState(form: EventForm, id: number): EquipmentState {
  const chosen = form.equipment.find((e) => e.equipment_id === id);
  if (!chosen) return 'off';
  return chosen.is_required ? 'required' : 'optional';
}

function StepEquipment({ form, set }: StepProps) {
  const equipment = useEquipment();
  // Toque alterna: não pedir → opcional → obrigatório → não pedir
  const cycle = (id: number) => {
    const state = equipmentState(form, id);
    const rest = form.equipment.filter((e) => e.equipment_id !== id);
    if (state === 'required') set({ equipment: rest });
    else set({ equipment: [...rest, { equipment_id: id, is_required: state === 'optional' }] });
  };
  return (
    <>
      <Text style={font.caption}>Toque uma vez para “opcional” e de novo para “obrigatório”.</Text>
      {equipment.data ? (
        <View style={{ gap: spacing.sm }}>
          {equipment.data.map((item) => {
            const { label, color, border, background } = EQUIPMENT_LOOK[equipmentState(form, item.id)];
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}: ${label}`}
                onPress={() => cycle(item.id)}
                style={[styles.equipment, { backgroundColor: background, borderColor: border }]}>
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

/** Ex.: "Sábado, 5 de dez, 15h às 17h" e, se repetir, uma segunda linha com os dias. */
function scheduleText(form: EventForm): string {
  const end = new Date(form.start.getTime() + form.duration_minutes * 60_000);
  const when = `${formatLongDate(form.start.toISOString())}, ${formatTime(form.start)} às ${formatTime(end)}`;
  if (!form.repeat) return when;

  const days = WEEKDAYS.filter((w) => form.by_weekday.includes(w.value)).map((w) => w.label.toLowerCase());
  const until = form.until ? ` até ${formatLongDate(form.until.toISOString())}` : '';
  return `${when}\nRepete toda ${days.join(', ')}${until}`;
}

function equipmentText(form: EventForm, items: { id: number; name: string }[] = []): string {
  return form.equipment
    .map(({ equipment_id, is_required }) => {
      const name = items.find((item) => item.id === equipment_id)?.name ?? '';
      return `${name}${is_required ? ' (obrigatório)' : ''}`;
    })
    .join(', ');
}

function StepReview({ form, gym }: { form: EventForm; gym: Gym }) {
  const modalities = useModalities();
  const equipment = useEquipment();
  const selected = (modalities.data ?? []).filter((m) => form.modality_ids.includes(m.id));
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
      <Review label="Quando">{scheduleText(form)}</Review>
      <Review label="Onde">
        {form.use_gym_location ? formatAddress(gym) : form.address_override || 'Ponto marcado no mapa'}
      </Review>
      <Review label="Vagas">{form.capacity || 'Sem limite'}</Review>
      {form.equipment.length ? <Review label="Equipamentos">{equipmentText(form, equipment.data)}</Review> : null}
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
