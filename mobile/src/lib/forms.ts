import { z } from 'zod';

export const emailSchema = z.string().trim().email('E-mail inválido');
export const passwordSchema = z.string().min(8, 'Mínimo de 8 caracteres');

/** Aceita "77", "77,5" ou "77.5". */
export function parseDecimal(value: string): number | null {
  const n = Number(value.replace(',', '.').trim());
  return value.trim() && Number.isFinite(n) ? n : null;
}
