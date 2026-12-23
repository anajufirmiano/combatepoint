const COMMA_DECIMAL = /^(\d+|\d{1,3}(\.\d{3})+),\d{0,2}$/; // 25,50 · 1.000,50
const THOUSANDS = /^\d{1,3}(\.\d{3})+$/; // 1.000
const DOT_DECIMAL = /^\d+(\.\d{1,2})?$/; // 25 · 25.5 · 25.50

/**
 * Valor em reais digitado → centavos. Aceita o formato brasileiro e o ponto
 * decimal de alguns teclados; formato ambíguo ou inválido → null, sem adivinhar.
 */
export function parseMoneyToCents(text: string): number | null {
  const value = text.trim();
  if (COMMA_DECIMAL.test(value) || THOUSANDS.test(value)) {
    return toCents(value.replace(/\./g, '').replace(',', '.'));
  }
  return DOT_DECIMAL.test(value) ? toCents(value) : null;
}

const toCents = (decimal: string) => Math.round(Number(decimal) * 100);
