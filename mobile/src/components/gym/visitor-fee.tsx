import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Chip, TextField } from '@/components/ui';
import { colors, font, fonts, radius, spacing, states, tints } from '@/lib/theme';
import {
  type FeePayment,
  PAYMENT_LABEL,
  type VisitorFeeFields,
  type VisitorFeeValue,
  feeAmountError,
  formatReais,
} from '@/lib/visitor-fee';

/** Cadastro e edição da academia: Gratuito ou Com taxa de visitante (valor, quando pagar, chave Pix). */
export function VisitorFeePicker({ value, onChange }: { value: VisitorFeeValue; onChange: (v: VisitorFeeValue) => void }) {
  const set = (patch: Partial<VisitorFeeValue>) => onChange({ ...value, ...patch });
  return (
    <View style={styles.block} testID="visitor-fee-picker">
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Taxa de visitante">
        <Chip label="Gratuito" selected={value.kind === 'free'} onPress={() => set({ kind: 'free' })} />
        <Chip label="Com taxa de visitante" selected={value.kind === 'paid'} onPress={() => set({ kind: 'paid' })} />
      </View>
      {value.kind === 'paid' ? (
        <View style={styles.block}>
          <TextField
            label="Valor da taxa (opcional)"
            value={value.amount}
            onChangeText={(amount) => set({ amount })}
            keyboardType="decimal-pad"
            placeholder="R$ 25,00"
            error={feeAmountError(value) ?? undefined}
          />
          <Text style={font.label}>Quando pagar</Text>
          <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Quando pagar">
            {(Object.keys(PAYMENT_LABEL) as FeePayment[]).map((p) => (
              <Chip key={p} label={PAYMENT_LABEL[p]} selected={value.payment === p} onPress={() => set({ payment: value.payment === p ? null : p })} />
            ))}
          </View>
          <TextField
            label="Chave Pix da academia (opcional)"
            value={value.pixKey}
            onChangeText={(pixKey) => set({ pixKey })}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={140}
            placeholder="E-mail, telefone, CNPJ ou chave aleatória"
          />
          <Text style={font.caption}>O pagamento é direto com a academia. O CombatePoint não cobra nem intermedeia.</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Detalhe da academia e do treino: deixa claro se é gratuito ou com taxa, e como pagar. */
export function VisitorFeeCard({ fee }: { fee: Partial<VisitorFeeFields> | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!fee?.visitor_fee) return null;
  const paid = fee.visitor_fee === 'paid';
  const copy = async () => {
    if (!fee.pix_key) return;
    await Clipboard.setStringAsync(fee.pix_key);
    setCopied(true);
  };
  return (
    <View style={[styles.card, paid ? styles.cardPaid : styles.cardFree]} testID="visitor-fee-card">
      <View style={styles.head}>
        <Icon name={paid ? 'ticket' : 'check'} size={18} color={paid ? colors.dayUse : colors.success} />
        <Text style={styles.title}>{paid ? 'Taxa de visitante' : 'Gratuito para visitantes'}</Text>
        {paid && fee.visitor_fee_cents != null ? <Text style={styles.amount}>{formatReais(fee.visitor_fee_cents)}</Text> : null}
      </View>
      {paid && fee.visitor_fee_payment ? (
        <Text style={font.body}>
          {fee.visitor_fee_payment === 'pix_before'
            ? 'Pague antes, por Pix direto para a academia.'
            : 'Pague na hora, direto na academia.'}
        </Text>
      ) : null}
      {paid && fee.pix_key ? (
        <View style={styles.pixRow}>
          <View style={{ flex: 1 }}>
            <Text style={font.caption}>Chave Pix</Text>
            <Text style={styles.pixKey} selectable numberOfLines={1}>
              {fee.pix_key}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copiar chave Pix"
            onPress={copy}
            style={({ pressed }) => [styles.copy, pressed && { backgroundColor: states.surfacePressed }]}>
            <Icon name={copied ? 'check' : 'copy'} size={16} color={colors.primary} />
            <Text style={styles.copyText}>{copied ? 'Copiada' : 'Copiar chave Pix'}</Text>
          </Pressable>
        </View>
      ) : null}
      {paid ? <Text style={font.caption}>O pagamento é direto com a academia, fora do app.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  cardPaid: { borderColor: colors.dayUse, backgroundColor: colors.surface },
  cardFree: { borderColor: colors.success, backgroundColor: tints.success },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, fontFamily: fonts.displaySemi, fontSize: 16, color: colors.textPrimary },
  amount: { fontFamily: fonts.displaySemi, fontSize: 16, color: colors.textPrimary },
  pixRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pixKey: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  copy: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  copyText: { fontFamily: fonts.displaySemi, fontSize: 13, color: colors.primary },
});
