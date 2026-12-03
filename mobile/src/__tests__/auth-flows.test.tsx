import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ForgotPassword from '@/app/(auth)/forgot-password';
import Login from '@/app/(auth)/login';
import Register from '@/app/(auth)/register';
import ResetPassword from '@/app/(auth)/reset-password';
import { normalizeInstagram, registerBody, registerSchema, resetSchema } from '@/lib/auth-forms';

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

const MODALITIES = [
  { id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling', ranks: [] },
  { id: 5, slug: 'muay-thai', name: 'Muay Thai', category: 'striking', ranks: [] },
];
const LOOKUP = [{ id: 'g1', name: 'Leão BJJ', neighborhood: 'Manilha', city: 'Itaboraí', state: 'RJ' }];
jest.mock('@/api/queries', () => ({
  useModalities: () => ({ data: MODALITIES }),
  useGymLookup: (q: string) => ({ data: q.trim().length >= 2 ? LOOKUP : [], isFetching: false }),
}));
const mockLocation = { location: { lat: -22.74, lng: -42.86 }, granted: true, ready: true };
jest.mock('@/hooks/use-location', () => ({
  FALLBACK_LOCATION: { lat: -22.9519, lng: -43.184 },
  useCurrentLocation: () => mockLocation,
}));
jest.mock('@/components/location-picker', () => ({ LocationPicker: () => null }));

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
  const access = { email: 'ana@example.com', password: 'senha-forte-123', confirm: 'senha-forte-123' };
  const athlete = { ...access, role: 'athlete' as const, full_name: 'Ana Júlia' };
  const gym = {
    ...access,
    role: 'gym' as const,
    gym_name: 'Leão BJJ',
    street: 'Rua 1',
    number: '10',
    neighborhood: 'Manilha',
    city: 'Itaboraí',
    state: 'rj',
    modality_ids: [1],
    instagram: '@leao.bjj',
  };

  it('atleta exige nome, senha de 8+ e confirmação igual', () => {
    expect(registerSchema.safeParse(athlete).success).toBe(true);
    const r = registerSchema.safeParse({ ...athlete, full_name: ' A ', confirm: 'outra-senha' });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toContain('Informe seu nome completo');
    expect(msgs).toContain('As senhas não conferem');
    expect(registerSchema.safeParse({ ...athlete, password: 'curta', confirm: 'curta' }).success).toBe(false);
  });

  it('academia exige nome da academia, endereço, UF e modalidade; não pede nome completo', () => {
    expect(registerSchema.safeParse(gym).success).toBe(true);
    const r = registerSchema.safeParse({ ...gym, gym_name: '', city: '', state: 'R', modality_ids: [] });
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toEqual(
      expect.arrayContaining([
        'Informe o nome da academia',
        'Informe a cidade',
        'UF com 2 letras',
        'Escolha pelo menos uma modalidade',
      ]),
    );
    expect(msgs).not.toContain('Informe seu nome completo');
    expect(registerSchema.safeParse({ ...gym, instagram: 'nome com espaço' }).success).toBe(false);
  });

  it('Instagram aceita @, nome ou link e guarda só o usuário', () => {
    expect(normalizeInstagram('@leao.bjj')).toBe('leao.bjj');
    expect(normalizeInstagram('https://www.instagram.com/leao_bjj/?hl=pt')).toBe('leao_bjj');
    expect(normalizeInstagram('   ')).toBeNull();
  });

  it('monta o corpo do cadastro de cada perfil', () => {
    const point = { lat: -22.74, lng: -42.86 };
    expect(registerBody({ ...athlete, home_gym: { id: null, name: ' Equipe X ' } }, point)).toEqual({
      email: 'ana@example.com',
      password: 'senha-forte-123',
      role: 'athlete',
      full_name: 'Ana Júlia',
      home_gym_id: null,
      home_gym_name: 'Equipe X',
    });
    const body = registerBody(gym, point);
    expect(body.full_name).toBeUndefined();
    expect(body.gym).toMatchObject({ name: 'Leão BJJ', state: 'RJ', instagram: 'leao.bjj', location: point, modality_ids: [1] });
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
  const fillAccess = async () => {
    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-123');
  };

  it('atleta escolhe a academia que frequenta e já entra', async () => {
    mockPost.mockResolvedValue({ data: AUTH });
    await render(<Register />);
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    const gymField = screen.getByLabelText('Academia que frequenta (opcional)');
    await fireEvent(gymField, 'focus');
    await fireEvent.changeText(gymField, 'leao');
    await fireEvent.press(screen.getByRole('button', { name: 'Leão BJJ' }));
    expect(screen.getByLabelText('Academia vinculada: Leão BJJ')).toBeTruthy();
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(AUTH));
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/register', {
      body: {
        role: 'athlete',
        full_name: 'Ana Júlia',
        email: 'ana@example.com',
        password: 'senha-forte-123',
        home_gym_id: 'g1',
        home_gym_name: null,
      },
    });
  });

  it('atleta escolhe a faixa no cadastro e ela segue para o perfil', async () => {
    const { signupDraft } = jest.requireActual('@/lib/signup-draft');
    mockPost.mockResolvedValue({ data: AUTH });
    await render(<Register />);
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fireEvent.press(screen.getByRole('button', { name: 'Faixa azul' }));
    expect(screen.getByLabelText('Faixa / nível de experiência (opcional)').props.value).toBe('Faixa azul');
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(AUTH));
    expect(signupDraft.takeExperienceLevel()).toBe('Faixa azul');
    expect(signupDraft.peekExperienceLevel()).toBe('');
  });

  it('academia troca "Nome completo" por "Nome da Academia" e envia endereço, modalidades e Instagram', async () => {
    mockPost.mockResolvedValue({ data: { ...AUTH, user: { ...AUTH.user, role: 'gym' } } });
    await render(<Register />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Academia / Organizador' }));
    expect(screen.queryByLabelText('Nome completo')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Nome da Academia'), 'Leão BJJ');
    await fireEvent.changeText(screen.getByLabelText('Rua'), 'Rua Um');
    await fireEvent.changeText(screen.getByLabelText('Número'), '10');
    await fireEvent.changeText(screen.getByLabelText('Bairro'), 'Manilha');
    await fireEvent.changeText(screen.getByLabelText('Cidade'), 'Itaboraí');
    await fireEvent.changeText(screen.getByLabelText('UF'), 'rj');
    await fireEvent.press(screen.getByRole('button', { name: 'Jiu-Jitsu' }));
    await fireEvent.changeText(screen.getByLabelText('Instagram da academia'), '@leao.bjj');
    await fireEvent.changeText(screen.getByLabelText('Professor(a) responsável'), 'Prof. Léo');
    await fireEvent.changeText(screen.getByLabelText('WhatsApp de contato (opcional)'), '21 99999-0000');
    await fireEvent.press(screen.getByRole('button', { name: 'No-Gi' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Taxa de visitante' }));
    // Gratuito e Taxa de visitante se excluem
    await fireEvent.press(screen.getByRole('button', { name: 'Gratuito' }));
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalled());
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/register', {
      body: {
        role: 'gym',
        email: 'ana@example.com',
        password: 'senha-forte-123',
        gym: {
          name: 'Leão BJJ',
          street: 'Rua Um',
          number: '10',
          neighborhood: 'Manilha',
          city: 'Itaboraí',
          state: 'RJ',
          location: { lat: -22.74, lng: -42.86 },
          modality_ids: [1],
          instagram: 'leao.bjj',
          whatsapp: '21 99999-0000',
          head_instructor: 'Prof. Léo',
          open_mat_tags: ['no_gi', 'free'],
        },
      },
    });
  });

  it('academia sem modalidade não envia', async () => {
    await render(<Register />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Academia / Organizador' }));
    await fireEvent.changeText(screen.getByLabelText('Nome da Academia'), 'Leão BJJ');
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Escolha pelo menos uma modalidade')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('mostra o erro de e-mail já cadastrado', async () => {
    mockPost.mockResolvedValue({ data: undefined, error: { detail: 'E-mail já cadastrado' } });
    await render(<Register />);
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('E-mail já cadastrado')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('não envia se as senhas não conferem', async () => {
    await render(<Register />);
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fillAccess();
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
