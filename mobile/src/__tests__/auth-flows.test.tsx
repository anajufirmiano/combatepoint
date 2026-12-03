import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ForgotPassword from '@/app/(auth)/forgot-password';
import Login from '@/app/(auth)/login';
import Register from '@/app/(auth)/register';
import ResetPassword from '@/app/(auth)/reset-password';
import { registerSchema, resetSchema } from '@/lib/auth-forms';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: (...a: unknown[]) => mockReplace(...a) },
  useLocalSearchParams: () => mockParams,
}));

const mockPost = jest.fn();
jest.mock('@/api/client', () => ({
  api: { POST: (...a: unknown[]) => mockPost(...a) },
  errorMessage: (e: { detail?: string }) => e?.detail ?? 'Algo deu errado. Tente de novo.',
}));

const mockSignIn = jest.fn();
jest.mock('@/stores/session', () => ({
  useSession: (sel: (s: { signIn: typeof mockSignIn }) => unknown) => sel({ signIn: mockSignIn }),
}));

const AUTH = {
  access_token: 'a',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 900,
  user: { id: 'u1', email: 'ana@example.com', full_name: 'Ana Júlia', role: 'athlete', profile_completed: false },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

describe('validação dos formulários', () => {
  const valid = {
    role: 'gym' as const,
    full_name: 'Ana Júlia',
    email: 'ana@example.com',
    password: 'senha-forte-123',
    confirm: 'senha-forte-123',
  };

  it('cadastro exige nome, senha de 8+ e confirmação igual', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    const r = registerSchema.safeParse({ ...valid, full_name: ' A ', confirm: 'outra-senha' });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toContain('Informe seu nome completo');
    expect(msgs).toContain('As senhas não conferem');
    expect(registerSchema.safeParse({ ...valid, password: 'curta', confirm: 'curta' }).success).toBe(false);
  });

  it('redefinição exige código de 6 números', () => {
    const base = { code: '123456', password: 'nova-senha-1', confirm: 'nova-senha-1' };
    expect(resetSchema.safeParse(base).success).toBe(true);
    expect(resetSchema.safeParse({ ...base, code: '12a456' }).success).toBe(false);
    expect(resetSchema.safeParse({ ...base, confirm: 'x' }).success).toBe(false);
  });
});

describe('tela de login', () => {
  it('tem os links de esqueci minha senha e criar conta', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByRole('link', { name: 'Esqueci minha senha' }));
    expect(mockPush).toHaveBeenCalledWith('/forgot-password');
    await fireEvent.press(screen.getByRole('link', { name: 'Criar conta' }));
    expect(mockReplace).toHaveBeenCalledWith('/register');
  });
});

describe('cadastro', () => {
  const fill = async () => {
    await fireEvent.press(screen.getByRole('radio', { name: 'Academia / Organizador' }));
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-123');
  };

  it('cria a conta com nome e perfil e já entra', async () => {
    mockPost.mockResolvedValue({ data: AUTH });
    await render(<Register />);
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(AUTH));
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/register', {
      body: { role: 'gym', full_name: 'Ana Júlia', email: 'ana@example.com', password: 'senha-forte-123' },
    });
  });

  it('mostra o erro de e-mail já cadastrado', async () => {
    mockPost.mockResolvedValue({ data: undefined, error: { detail: 'E-mail já cadastrado' } });
    await render(<Register />);
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('E-mail já cadastrado')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('não envia se as senhas não conferem', async () => {
    await render(<Register />);
    await fill();
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'diferente-123');
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('As senhas não conferem')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });
});

describe('recuperação de senha', () => {
  it('pede o código e leva para a nova senha (com o código de desenvolvimento)', async () => {
    mockPost.mockResolvedValue({ data: { detail: 'ok', debug_code: '123456' } });
    await render(<ForgotPassword />);
    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar código' }));
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/reset-password',
        params: { email: 'ana@example.com', devCode: '123456' },
      }),
    );
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/password/forgot', { body: { email: 'ana@example.com' } });
  });

  it('salva a nova senha com o código e entra na conta', async () => {
    mockParams = { email: 'ana@example.com', devCode: '123456' };
    mockPost.mockResolvedValue({ data: AUTH });
    await render(<ResetPassword />);
    expect(screen.getByTestId('dev-code')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '123456');
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'nova-senha-456');
    await fireEvent.changeText(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-456');
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(AUTH));
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/password/reset', {
      body: { email: 'ana@example.com', code: '123456', new_password: 'nova-senha-456' },
    });
  });

  it('mostra erro de código inválido em vermelho de alerta', async () => {
    mockParams = { email: 'ana@example.com' };
    mockPost.mockResolvedValue({ data: undefined, error: { detail: 'Código inválido ou expirado. Peça um novo código.' } });
    await render(<ResetPassword />);
    expect(screen.queryByTestId('dev-code')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '000000');
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'nova-senha-456');
    await fireEvent.changeText(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-456');
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText('Código inválido ou expirado. Peça um novo código.')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});
