/**
 * Fluxo principal do atleta nas telas reais, com a camada de API de verdade
 * (openapi-fetch + React Query) e só o `fetch` simulado. Confere que o corpo de
 * cada requisição bate com o que o backend espera (schemas Pydantic) e que a tela
 * reage à resposta: confirmar presença, pedir aprovação, erro da API e excluir conta.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import AttendModal from '@/app/attend/[id]';
import DeleteAccount from '@/app/settings/delete-account';
import { useSession } from '@/stores/session';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'occ-1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

type Call = { method: string; path: string; auth: string | null; body: unknown };
let calls: Call[] = [];
let routes: Record<string, () => Response> = {};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = jest.fn(async (input: Request) => {
  const url = new URL(input.url);
  const text = await input.clone().text();
  calls.push({
    method: input.method,
    path: url.pathname,
    auth: input.headers.get('Authorization'),
    body: text ? JSON.parse(text) : undefined,
  });
  const handler = routes[`${input.method} ${url.pathname}`];
  if (!handler) throw new Error(`rota não simulada: ${input.method} ${url.pathname}`);
  return handler();
});

beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});

let queryClient: QueryClient;
beforeEach(() => {
  calls = [];
  routes = {};
  jest.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  useSession.setState({
    status: 'signedIn',
    accessToken: 'token-do-atleta',
    refreshToken: 'refresh-do-atleta',
    user: { id: 'u1', role: 'athlete' } as never,
  });
});
afterEach(() => queryClient.clear());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

function occurrence(overrides: object = {}) {
  return {
    id: 'occ-1',
    event_id: 'ev-1',
    title: 'Open Mat BJJ',
    starts_at: '2026-12-05T15:00:00-03:00',
    ends_at: '2026-12-05T17:00:00-03:00',
    access_mode: 'open',
    gym: { id: 'g1', name: 'Copa Fight' },
    equipment: [
      { item: { id: 2, name: 'Protetor bucal' }, is_required: true },
      { item: { id: 5, name: 'Caneleira' }, is_required: false },
    ],
    ...overrides,
  };
}

describe('confirmar presença', () => {
  it('só libera depois dos itens obrigatórios e envia o corpo que a API espera', async () => {
    routes['GET /api/v1/occurrences/occ-1'] = () => json(occurrence());
    routes['POST /api/v1/occurrences/occ-1/attendance'] = () => json({ id: 'att-1', status: 'confirmed' }, 201);

    await render(<AttendModal />, { wrapper });
    const button = await screen.findByRole('button', { name: 'Confirmar presença' });
    expect(screen.getByText('Marque os itens obrigatórios para confirmar.')).toBeTruthy();

    await fireEvent.press(button);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);

    await fireEvent.press(screen.getByRole('checkbox', { name: /Protetor bucal/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post).toEqual({
      method: 'POST',
      path: '/api/v1/occurrences/occ-1/attendance',
      auth: 'Bearer token-do-atleta',
      body: { equipment_ack: true, message: null }, // AttendanceCreate no backend
    });
  });

  it('treino com aprovação manda a mensagem para a academia', async () => {
    routes['GET /api/v1/occurrences/occ-1'] = () =>
      json(occurrence({ access_mode: 'approval_required', equipment: [] }));
    routes['POST /api/v1/occurrences/occ-1/attendance'] = () => json({ id: 'att-1', status: 'pending' }, 201);

    await render(<AttendModal />, { wrapper });
    await fireEvent.changeText(
      await screen.findByLabelText('Mensagem para a academia (opcional)'),
      '  Faixa roxa, 77 kg  ',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      equipment_ack: true,
      message: 'Faixa roxa, 77 kg',
    });
  });

  it('mostra o erro da API (treino lotado) e não fecha a tela', async () => {
    routes['GET /api/v1/occurrences/occ-1'] = () => json(occurrence({ equipment: [] }));
    routes['POST /api/v1/occurrences/occ-1/attendance'] = () => json({ detail: 'Treino lotado' }, 409);

    await render(<AttendModal />, { wrapper });
    await fireEvent.press(await screen.findByRole('button', { name: 'Confirmar presença' }));

    expect(await screen.findByText('Treino lotado')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('excluir conta (LGPD)', () => {
  function pressConfirmInAlert(alert: jest.SpyInstance) {
    const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
    return act(async () => buttons.find((b) => b.style === 'destructive')!.onPress!());
  }

  it('pede a senha, confirma no alerta, chama a API e encerra a sessão local', async () => {
    const signOut = jest.fn(async () => {});
    useSession.setState({ signOut });
    routes['POST /api/v1/me/delete'] = () => new Response(null, { status: 204 });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    await render(<DeleteAccount />, { wrapper });
    expect(screen.getByText(/Suas presenças confirmadas são canceladas/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Digite sua senha para confirmar'), 'senha-forte-123');
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir minha conta' }));
    expect(calls).toHaveLength(0); // nada sai antes de confirmar no alerta

    await pressConfirmInAlert(alert);
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/api/v1/me/delete',
        auth: 'Bearer token-do-atleta',
        body: { password: 'senha-forte-123' }, // DeleteAccountIn no backend
      },
    ]);
  });

  it('senha errada mostra o erro e mantém a sessão', async () => {
    const signOut = jest.fn(async () => {});
    useSession.setState({ signOut });
    routes['POST /api/v1/me/delete'] = () => json({ detail: 'Senha incorreta' }, 403);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    await render(<DeleteAccount />, { wrapper });
    await fireEvent.changeText(screen.getByLabelText('Digite sua senha para confirmar'), 'errada');
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir minha conta' }));
    await pressConfirmInAlert(alert);

    expect(await screen.findByText('Senha incorreta')).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });
});
