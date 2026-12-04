import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { DEFAULT_MODALITIES } from '@/api/catalog';
import { errorMessage } from '@/api/client';
import { fetchWithTimeout, TimeoutError } from '@/api/http';
import { useModalities } from '@/api/queries';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const fetchMock = jest.fn();
beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
beforeEach(() => fetchMock.mockReset());

/** fetch que nunca responde, mas respeita o AbortSignal (como uma API inacessível). */
function hangingFetch(_input: unknown, init?: RequestInit) {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });
}

describe('catálogo embutido', () => {
  it('tem as 8 modalidades com ids e slugs da API', () => {
    expect(DEFAULT_MODALITIES.map((m) => [m.id, m.slug])).toEqual([
      [1, 'bjj'],
      [2, 'luta_livre'],
      [3, 'judo'],
      [4, 'wrestling'],
      [5, 'muay_thai'],
      [6, 'boxing'],
      [7, 'taekwondo'],
      [8, 'mma'],
    ]);
    const rankIds = DEFAULT_MODALITIES.flatMap((m) => m.ranks.map((r) => r.id));
    expect(new Set(rankIds).size).toBe(rankIds.length);
    expect(rankIds).toHaveLength(45);
  });

  it('useModalities entrega o catálogo na hora, mesmo com a API parada', async () => {
    fetchMock.mockImplementation(hangingFetch);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useModalities(), { wrapper });
    expect(result.current.data).toBe(DEFAULT_MODALITIES);
    expect(result.current.isPending).toBe(false);
    client.clear();
  });
});

describe('fetchWithTimeout', () => {
  it('desiste depois do tempo limite com mensagem amigável', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);
    const promise = fetchWithTimeout('http://api/x', {}, 1000);
    jest.advanceTimersByTime(1000);
    await expect(promise).rejects.toBeInstanceOf(TimeoutError);
    jest.useRealTimers();
    expect(errorMessage(new TimeoutError())).toMatch(/demorou para responder/);
  });

  it('devolve a resposta quando a API responde a tempo', async () => {
    fetchMock.mockResolvedValueOnce(new Response('ok', { status: 200 }));
    const res = await fetchWithTimeout('http://api/x');
    expect(res.status).toBe(200);
  });
});
