import createClient from 'openapi-fetch';

import { useSession } from '@/stores/session';

import { API_URL } from './config';
import { fetchWithTimeout, TimeoutError } from './http';
import type { paths } from './schema';

/** fetch com token e uma nova tentativa após renovar a sessão quando a API responde 401. */
export async function authFetch(request: Request): Promise<Response> {
  const retry = request.clone();
  const { accessToken } = useSession.getState();
  if (accessToken) request.headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetchWithTimeout(request);
  if (response.status !== 401 || !useSession.getState().refreshToken) return response;

  const refreshed = await useSession.getState().refresh();
  if (!refreshed) return response;
  retry.headers.set('Authorization', `Bearer ${useSession.getState().accessToken}`);
  return fetchWithTimeout(retry);
}

export const api = createClient<paths>({
  baseUrl: API_URL,
  fetch: authFetch,
  querySerializer: { array: { style: 'form', explode: true } },
});

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

type ValidationItem = { msg?: string; loc?: (string | number)[] };

export function errorMessage(error: unknown, fallback = 'Algo deu errado. Tente de novo.'): string {
  if (error instanceof ApiError || error instanceof TimeoutError) return error.message;
  if (error && typeof error === 'object' && 'detail' in error) {
    const detail = (error as { detail: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length) {
      const first = detail[0] as ValidationItem;
      return (first.msg ?? fallback).replace(/^Value error, /, '');
    }
  }
  if (error instanceof TypeError) return 'Sem conexão com o servidor.';
  return fallback;
}

/** Converte o retorno do openapi-fetch em dado ou exceção (para o React Query). */
export async function unwrap<T>(
  promise: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await promise;
  if (error !== undefined || !response.ok) {
    throw new ApiError(errorMessage(error), response.status);
  }
  return data as T;
}
