import * as SecureStore from 'expo-secure-store';

import { ApiError, authFetch, errorMessage, unwrap } from '@/api/client';
import { useSession } from '@/stores/session';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = jest.fn();
beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});

beforeEach(() => {
  fetchMock.mockReset();
  useSession.setState({
    status: 'signedIn',
    user: { id: 'u1', email: 'a@b.com', role: 'athlete', profile_completed: true, terms_pending: false, consent_requirement: 'none' },
    accessToken: 'old-access',
    refreshToken: 'old-refresh',
  });
});

describe('authFetch', () => {
  it('manda o token de acesso', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await authFetch(new Request('http://api/x'));
    const req = fetchMock.mock.calls[0][0] as Request;
    expect(req.headers.get('Authorization')).toBe('Bearer old-access');
  });

  it('renova a sessão no 401 e repete a requisição uma vez', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: 'expirado' }))
      .mockResolvedValueOnce(json(200, { access_token: 'new-access', refresh_token: 'new-refresh' }))
      .mockResolvedValueOnce(json(200, { ok: true }));

    const res = await authFetch(new Request('http://api/x'));

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retry = fetchMock.mock.calls[2][0] as Request;
    expect(retry.headers.get('Authorization')).toBe('Bearer new-access');
    expect(useSession.getState().refreshToken).toBe('new-refresh');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('combatspot.refresh_token', 'new-refresh');
  });

  it('desloga quando o refresh é recusado', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: 'expirado' }))
      .mockResolvedValueOnce(json(401, { detail: 'refresh inválido' }))
      .mockResolvedValue(new Response(null, { status: 204 }));

    const res = await authFetch(new Request('http://api/x'));

    expect(res.status).toBe(401);
    expect(useSession.getState().status).toBe('signedOut');
    expect(useSession.getState().accessToken).toBeNull();
  });

  it('várias requisições com 401 renovam uma vez só', async () => {
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (input: Request | string) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return json(200, { access_token: 'new-access', refresh_token: 'new-refresh' });
      }
      const auth = (input as Request).headers.get('Authorization');
      return auth === 'Bearer new-access' ? json(200, {}) : json(401, {});
    });

    const results = await Promise.all([1, 2, 3].map(() => authFetch(new Request('http://api/x'))));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refreshCalls).toBe(1);
  });
});

describe('erros da API', () => {
  it('mensagem de detail simples e de validação', () => {
    expect(errorMessage({ detail: 'Treino lotado' })).toBe('Treino lotado');
    expect(errorMessage({ detail: [{ msg: 'Value error, Peso inválido' }] })).toBe('Peso inválido');
    expect(errorMessage(new TypeError('Network request failed'))).toBe('Sem conexão com o servidor.');
  });

  it('unwrap lança ApiError com status', async () => {
    const promise = Promise.resolve({ error: { detail: 'Treino lotado' }, response: new Response(null, { status: 409 }) });
    await expect(unwrap(promise)).rejects.toEqual(expect.objectContaining({ message: 'Treino lotado', status: 409 }));
    await expect(unwrap(promise)).rejects.toBeInstanceOf(ApiError);
  });
});
