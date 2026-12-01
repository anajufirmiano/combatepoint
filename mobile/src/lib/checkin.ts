/**
 * Lê o conteúdo do QR de check-in: combatspot://checkin/<ocorrência>?code=<código>.
 * Aceita também só o código (digitado à mão).
 */
export function parseCheckinPayload(raw: string): { occurrenceId: string | null; code: string } | null {
  const text = raw.trim();
  const m = text.match(/^combatspot:\/\/checkin\/([0-9a-f-]{36})\?code=([A-Za-z0-9_-]+)$/i);
  if (m) return { occurrenceId: m[1].toLowerCase(), code: m[2] };
  if (/^[A-Za-z0-9_-]{4,64}$/.test(text)) return { occurrenceId: null, code: text };
  return null;
}

/** Janela de check-in do backend: de 30 min antes do início até o fim. */
export function checkinWindowOpen(startsAt: string, endsAt: string, now = Date.now()): boolean {
  return now >= new Date(startsAt).getTime() - 30 * 60_000 && now <= new Date(endsAt).getTime();
}
