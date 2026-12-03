import type { Gym } from '@/api/types';

export type VisitorFeeKind = 'free' | 'paid';
export type FeePayment = 'on_site' | 'pix_before';

/** Estado do formulário: o valor fica em texto ("25,00") até salvar. */
export type VisitorFeeValue = {
  kind: VisitorFeeKind | null;
  amount: string;
  payment: FeePayment | null;
  pixKey: string;
};

export type VisitorFeeFields = Pick<Gym, 'visitor_fee' | 'visitor_fee_cents' | 'visitor_fee_payment' | 'pix_key'>;

export const EMPTY_VISITOR_FEE: VisitorFeeValue = { kind: null, amount: '', payment: null, pixKey: '' };

export const PAYMENT_LABEL: Record<FeePayment, string> = {
  on_site: 'Paga na hora',
  pix_before: 'Paga antes (Pix direto)',
};

/** "25", "25,5", "R$ 25,00" → 2500 centavos; null se vazio ou inválido. */
export function parseReais(text: string): number | null {
  const clean = text.replace(/R\$\s?/i, '').replace(/\./g, '').replace(',', '.').trim();
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

/** 2500 → "R$ 25,00". */
export function formatReais(cents: number): string {
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}

export function feeFromGym(g: Partial<VisitorFeeFields>): VisitorFeeValue {
  return {
    kind: g.visitor_fee ?? null,
    amount: g.visitor_fee_cents != null ? (g.visitor_fee_cents / 100).toFixed(2).replace('.', ',') : '',
    payment: g.visitor_fee_payment ?? null,
    pixKey: g.pix_key ?? '',
  };
}

/** Corpo para a API: gratuito (ou não informado) não leva valor, pagamento nem chave. */
export function feeToBody(v: VisitorFeeValue): VisitorFeeFields {
  if (v.kind !== 'paid') {
    return { visitor_fee: v.kind, visitor_fee_cents: null, visitor_fee_payment: null, pix_key: null };
  }
  return {
    visitor_fee: 'paid',
    visitor_fee_cents: parseReais(v.amount),
    visitor_fee_payment: v.payment,
    pix_key: v.pixKey.trim() || null,
  };
}

/** Erro do valor digitado (o valor é opcional, mas se vier precisa ser número). */
export function feeAmountError(v: VisitorFeeValue): string | null {
  if (v.kind !== 'paid' || !v.amount.trim()) return null;
  const cents = parseReais(v.amount);
  if (cents == null) return 'Valor inválido. Ex.: 25,00';
  if (cents > 100_000) return 'Até R$ 1.000,00';
  return null;
}

/** Frase curta da taxa: "Gratuito" ou "Taxa de visitante: R$ 25,00 · Paga antes (Pix direto)". */
export function feeSummary(f: Partial<VisitorFeeFields>): string | null {
  if (f.visitor_fee === 'free') return 'Gratuito';
  if (f.visitor_fee !== 'paid') return null;
  const parts = [f.visitor_fee_cents != null ? formatReais(f.visitor_fee_cents) : null, f.visitor_fee_payment ? PAYMENT_LABEL[f.visitor_fee_payment] : null];
  const detail = parts.filter(Boolean).join(' · ');
  return detail ? `Taxa de visitante: ${detail}` : 'Taxa de visitante';
}
