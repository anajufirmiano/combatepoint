/** Tempo máximo de espera por uma resposta da API antes de desistir (rede ruim, IP errado). */
export const REQUEST_TIMEOUT_MS = 15_000;

export class TimeoutError extends Error {
  constructor() {
    super('O servidor demorou para responder. Verifique sua conexão e tente de novo.');
    this.name = 'TimeoutError';
  }
}

/**
 * fetch com tempo limite. Sem isso, uma API inacessível (por exemplo um IP de rede local
 * que mudou) deixa a requisição pendurada e a tela presa no carregando para sempre.
 */
export async function fetchWithTimeout(
  input: RequestInfo,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new TimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
