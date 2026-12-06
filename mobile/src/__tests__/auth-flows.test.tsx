import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { CATALOG as mockCatalog } from '@/test-utils/catalog';

import ForgotPassword from '@/app/(auth)/forgot-password';
import Login from '@/app/(auth)/login';
import Register from '@/app/(auth)/register';
import ResetPassword from '@/app/(auth)/reset-password';
import VerifyEmail from '@/app/(auth)/verify-email';
import {
  formatCountdown,
  normalizeInstagram,
  registerBody,
  registerSchema,
  resetSchema,
  verifyEmailSchema,
} from '@/lib/auth-forms';
import { usePendingVerification } from '@/stores/pending-verification';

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

const LOOKUP = [{ id: 'g1', name: 'Leão BJJ', neighborhood: 'Manilha', city: 'Itaboraí', state: 'RJ' }];
jest.mock('@/api/queries', () => ({
  useModalities: () => ({ data: mockCatalog }),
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

const REGISTERED = {
  detail: 'Enviamos um código',
  email: 'ana@example.com',
  verification_required: true,
  resend_in_seconds: 60,
  user: AUTH.user,
  debug_code: '654321',
};

/** Resposta do openapi-fetch com status e cabeçalhos (para 403/429). */
const reply = (status: number, headers: Record<string, string> = {}, body: unknown = {}) => ({
  data: status < 300 ? body : undefined,
  error: status >= 300 ? body : undefined,
  response: { status, headers: new Headers(headers) },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  usePendingVerification.getState().clear();
});

describe('validação dos formulários', () => {
  const access = { email: 'ana@example.com', password: 'senha-forte-123', confirm: 'senha-forte-123', accept_terms: true };
  const athlete = {
    ...access,
    role: 'athlete' as const,
    full_name: 'Ana Júlia',
    birth: '20/05/1995',
    sex: 'female' as const,
    modalities: [{ modality_id: 1, rank_id: 3, degree: 2 }],
  };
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
    adult_declaration: true,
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

  it('atleta exige nascimento válido, sexo, modalidade e graduação', () => {
    const r = registerSchema.safeParse({
      ...athlete,
      birth: '31/02/2000',
      sex: undefined,
      modalities: [],
    });
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toEqual(
      expect.arrayContaining(['Data inválida (DD/MM/AAAA)', 'Escolha o sexo', 'Escolha pelo menos uma modalidade']),
    );
    // uma das modalidades marcadas sem a graduação: o erro aponta para ela
    const noRank = registerSchema.safeParse({
      ...athlete,
      modalities: [
        { modality_id: 1, rank_id: 3, degree: null },
        { modality_id: 5, rank_id: null, degree: null },
      ],
    });
    expect(noRank.error!.issues).toEqual([
      expect.objectContaining({ path: ['modalities', 1, 'rank_id'], message: 'Escolha a graduação' }),
    ]);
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
      accept_terms: true,
      full_name: 'Ana Júlia',
      birth_date: '1995-05-20',
      sex: 'female',
      modalities: [{ modality_id: 1, rank_id: 3, degree: 2 }],
      home_gym_id: null,
      home_gym_name: 'Equipe X',
    });
    const body = registerBody(gym, point);
    expect(body.full_name).toBeUndefined();
    expect(body.gym).toMatchObject({ name: 'Leão BJJ', state: 'RJ', instagram: 'leao.bjj', location: point, modality_ids: [1] });
  });

  it('exige o aceite dos termos e, para menor de 18, a autorização do responsável', () => {
    const noTerms = registerSchema.safeParse({ ...athlete, accept_terms: false });
    expect(noTerms.error!.issues.map((i) => i.message)).toContain('Aceite os Termos de Uso e a Política de Privacidade');
    expect(registerSchema.safeParse({ ...gym, accept_terms: undefined }).success).toBe(false);
    const year = new Date().getFullYear() - 14;
    const minor = { ...athlete, birth: `10/01/${year}`, modalities: [{ modality_id: 1, rank_id: 1, degree: null }] };
    const r = registerSchema.safeParse(minor);
    expect(r.error!.issues.map((i) => i.message)).toContain('Menores de 18 anos precisam da autorização do responsável');
    expect(registerSchema.safeParse({ ...minor, guardian_consent: true }).success).toBe(true);
    expect(registerBody({ ...minor, guardian_consent: true }, { lat: 0, lng: 0 })).toMatchObject({ guardian_consent: true });
    expect(registerBody(athlete, { lat: 0, lng: 0 })).not.toHaveProperty('guardian_consent');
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

describe('login com e-mail não confirmado', () => {
  it('leva para a tela do código pedindo um novo', async () => {
    mockPost.mockResolvedValue(
      reply(403, { 'X-Error-Code': 'email_not_verified' }, { detail: 'Confirme seu e-mail para entrar.' }),
    );
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('E-mail'), ' ana@example.com ');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/verify-email',
        params: { email: 'ana@example.com', send: '1' },
      }),
    );
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(usePendingVerification.getState().password).toBe('senha-forte-123');
  });

  it('conta desativada (403 sem o código) mostra o erro', async () => {
    mockPost.mockResolvedValue(reply(403, {}, { detail: 'Conta desativada' }));
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Conta desativada')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('confirmação de e-mail', () => {
  it('valida o código e formata a contagem', () => {
    expect(verifyEmailSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(verifyEmailSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(9)).toBe('0:09');
    expect(formatCountdown(-3)).toBe('0:00');
  });

  it('confirma com o código e entra na conta', async () => {
    mockParams = { email: 'ana@example.com', devCode: '654321', wait: '60' };
    mockPost.mockResolvedValue({ data: AUTH });
    await render(<VerifyEmail />);
    expect(screen.getByTestId('dev-code')).toBeTruthy();
    expect(screen.getByText(/ana@example.com/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar e-mail' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(AUTH));
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/verify-email', {
      body: { email: 'ana@example.com', code: '654321' },
    });
  });

  it('mostra erro de código inválido', async () => {
    mockParams = { email: 'ana@example.com' };
    mockPost.mockResolvedValue({ data: undefined, error: { detail: 'Código inválido ou expirado. Peça um novo código.' } });
    await render(<VerifyEmail />);
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '000000');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar e-mail' }));
    expect(await screen.findByText('Código inválido ou expirado. Peça um novo código.')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('reenviar fica bloqueado por 60 s e libera depois', async () => {
    jest.useFakeTimers();
    try {
      mockParams = { email: 'ana@example.com', wait: '60' };
      mockPost.mockResolvedValue({ data: { detail: 'ok', resend_in_seconds: 60, debug_code: '111222' } });
      await render(<VerifyEmail />);
      const locked = screen.getByRole('button', { name: 'Reenviar código em 1:00' });
      expect(locked.props.accessibilityState.disabled).toBe(true);
      await act(async () => {
        jest.advanceTimersByTime(61_000);
      });
      const button = screen.getByRole('button', { name: 'Reenviar código' });
      expect(button.props.accessibilityState.disabled).toBe(false);
      await fireEvent.press(button);
      expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/resend-verification', {
        body: { email: 'ana@example.com' },
      });
      expect(await screen.findByText('111222')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Reenviar código em 1:00' })).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('vindo do login pede um código ao abrir e respeita o Retry-After', async () => {
    mockParams = { email: 'ana@example.com', send: '1' };
    mockPost.mockResolvedValue(reply(429, { 'Retry-After': '42' }, { detail: 'Aguarde 42 s' }));
    await render(<VerifyEmail />);
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/resend-verification', {
        body: { email: 'ana@example.com' },
      }),
    );
    expect(await screen.findByRole('button', { name: /Reenviar código em 0:4[12]/ })).toBeTruthy();
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('corrige o e-mail digitado errado', async () => {
    usePendingVerification.getState().set('ana@exmaple.com', 'senha-forte-123');
    mockParams = { email: 'ana@exmaple.com', wait: '60' };
    mockPost.mockResolvedValue({ data: { ...REGISTERED, debug_code: '999888' } });
    await render(<VerifyEmail />);
    await fireEvent.press(screen.getByRole('link', { name: 'Corrigir e-mail' }));
    await fireEvent.changeText(screen.getByLabelText('E-mail correto'), 'ana@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar código para este e-mail' }));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/change-email', {
        body: { email: 'ana@exmaple.com', password: 'senha-forte-123', new_email: 'ana@example.com' },
      }),
    );
    expect(await screen.findByText('999888')).toBeTruthy();
    expect(screen.getByText('E-mail corrigido. Enviamos um código novo para ele.')).toBeTruthy();
    expect(usePendingVerification.getState().email).toBe('ana@example.com');
  });

  it('e-mail não saiu no cadastro: avisa e libera o reenvio na hora', async () => {
    mockParams = { email: 'ana@example.com', wait: '0' };
    await render(<VerifyEmail />);
    expect(screen.getByText('Não conseguimos enviar o código agora. Toque em Reenviar código.')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Reenviar código' });
    expect(button.props.accessibilityState.disabled).toBe(false);
  });

  it('volta para o login', async () => {
    mockParams = { email: 'ana@example.com' };
    await render(<VerifyEmail />);
    expect(screen.queryByRole('link', { name: 'Corrigir e-mail' })).toBeNull(); // sem senha na memória
    await fireEvent.press(screen.getByRole('link', { name: 'Voltar para o login' }));
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });
});

describe('cadastro', () => {
  const fillAccess = async () => {
    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-123');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso e a Política de Privacidade' }));
  };

  const fillAthlete = async (birth = '20051995', modality = 'Jiu-Jitsu', rank = 'Roxa') => {
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), birth);
    await fireEvent.press(screen.getByRole('button', { name: 'Feminino' }));
    await fireEvent.press(screen.getByRole('button', { name: modality }));
    await fireEvent.press(screen.getByRole('button', { name: rank }));
  };

  it('atleta escolhe a academia que frequenta e vai confirmar o e-mail', async () => {
    mockPost.mockResolvedValue({ data: REGISTERED });
    await render(<Register />);
    await fillAthlete();
    const gymField = screen.getByLabelText('Academia que frequenta (opcional)');
    await fireEvent(gymField, 'focus');
    await fireEvent.changeText(gymField, 'leao');
    await fireEvent.press(screen.getByRole('button', { name: 'Leão BJJ' }));
    expect(screen.getByLabelText('Academia vinculada: Leão BJJ')).toBeTruthy();
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/verify-email',
        params: { email: 'ana@example.com', wait: '60', devCode: '654321' },
      }),
    );
    // sem sessão até confirmar; a senha fica só na memória para corrigir o e-mail
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(usePendingVerification.getState()).toMatchObject({ email: 'ana@example.com', password: 'senha-forte-123' });
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/register', {
      body: {
        role: 'athlete',
        accept_terms: true,
        full_name: 'Ana Júlia',
        birth_date: '1995-05-20',
        sex: 'female',
        modalities: [{ modality_id: 1, rank_id: 3, degree: null }],
        email: 'ana@example.com',
        password: 'senha-forte-123',
        home_gym_id: 'g1',
        home_gym_name: null,
      },
    });
  });

  it('campos do atleta seguem a ordem pedida', async () => {
    await render(<Register />);
    const labels = ['Nome completo', 'Data de nascimento', 'Sexo', 'Modalidade', 'Academia que frequenta (opcional)', 'E-mail', 'Senha', 'Confirmar senha'];
    const tree = JSON.stringify(screen.toJSON());
    const positions = labels.map((l) => tree.indexOf(`"${l}"`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    // só as 6 modalidades do atleta, nesta ordem
    const mods = ['Jiu-Jitsu', 'Luta Livre Esportiva', 'Judô', 'Muay Thai', 'Taekwondo', 'Boxe'];
    const modPos = mods.map((m) => tree.indexOf(`"${m}"`));
    expect([...modPos].sort((a, b) => a - b)).toEqual(modPos);
    expect(screen.queryByRole('button', { name: 'Wrestling' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'MMA' })).toBeNull();
  });

  it('faixa muda com a idade e a modalidade (Jiu-Jitsu infantil, adulto com graus, Muay Thai e Boxe)', async () => {
    await render(<Register />);
    await fireEvent.press(screen.getByRole('button', { name: 'Jiu-Jitsu' }));
    expect(screen.getByText('Informe a data de nascimento para ver as opções.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), '10012016');
    expect(screen.getByText('10 anos')).toBeTruthy();
    expect(screen.getByText('Infantil / Infanto-Juvenil (até 15 anos)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cinza' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Azul' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Verde' }));
    expect(screen.queryByLabelText('Graus ou tarjas')).toBeNull();

    // virou adulto: a verde deixa de valer, aparecem marrom/preta e os graus
    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), '20051995');
    expect(screen.getByText('Adulto (18 anos ou mais)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Verde' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Preta' }));
    expect(screen.getByLabelText('Graus ou tarjas')).toBeTruthy();

    // várias modalidades: cada uma ganha o seu card, e o Jiu-Jitsu continua marcado
    await fireEvent.press(screen.getByRole('button', { name: 'Muay Thai' }));
    const muayThai = within(screen.getByTestId('modality-card-muay_thai'));
    expect(muayThai.getByText('Prajied / Kruang')).toBeTruthy();
    expect(muayThai.getByRole('button', { name: 'Vermelha ponta Azul Claro' })).toBeTruthy();
    expect(screen.getByTestId('modality-card-bjj')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Boxe' }));
    const boxe = within(screen.getByTestId('modality-card-boxing'));
    expect(boxe.getByText('Tempo de prática / Nível')).toBeTruthy();
    expect(boxe.getByRole('button', { name: 'Competidor' })).toBeTruthy();
    expect(boxe.queryByRole('button', { name: 'Branca' })).toBeNull();
  });

  it('atleta adulto envia faixa com graus', async () => {
    mockPost.mockResolvedValue({ data: REGISTERED });
    await render(<Register />);
    await fillAthlete('20051995', 'Jiu-Jitsu', 'Marrom');
    await fireEvent.press(screen.getByRole('button', { name: '3' }));
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/verify-email' })));
    expect(mockPost.mock.calls[0][1].body).toMatchObject({
      modalities: [{ modality_id: 1, rank_id: 4, degree: 3 }],
      sex: 'female',
    });
  });

  it('academia troca "Nome completo" por "Nome da Academia" e envia endereço, modalidades e Instagram', async () => {
    mockPost.mockResolvedValue({ data: { ...REGISTERED, user: { ...AUTH.user, role: 'gym' } } });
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
    expect(screen.queryByRole('button', { name: 'Kimono' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'No-Gi' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Com taxa de visitante' }));
    await fireEvent.changeText(screen.getByLabelText('Valor da taxa (opcional)'), 'R$ 25,00');
    await fireEvent.press(screen.getByRole('button', { name: 'Paga antes (Pix direto)' }));
    await fireEvent.changeText(screen.getByLabelText('Chave Pix da academia (opcional)'), ' pix@leao.com ');
    await fillAccess();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Declaro que tenho 18 anos ou mais' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/verify-email' })));
    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/register', {
      body: {
        role: 'gym',
        accept_terms: true,
        adult_declaration: true,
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
          visitor_fee: 'paid',
          visitor_fee_cents: 2500,
          visitor_fee_payment: 'pix_before',
          pix_key: 'pix@leao.com',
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
    await fillAthlete();
    await fillAccess();
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('E-mail já cadastrado')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('não envia se as senhas não conferem', async () => {
    await render(<Register />);
    await fillAthlete();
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

describe('cadastro com várias modalidades', () => {
  it('chips primeiro; o card de graduação só aparece ao marcar e some ao remover', async () => {
    mockPost.mockResolvedValue({ data: REGISTERED });
    await render(<Register />);
    expect(screen.queryByTestId('modality-card-bjj')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Ana Júlia');
    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), '20051995');
    await fireEvent.press(screen.getByRole('button', { name: 'Feminino' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Jiu-Jitsu' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Muay Thai' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Judô' }));
    await fireEvent.press(within(screen.getByTestId('modality-card-bjj')).getByRole('button', { name: 'Roxa' }));
    await fireEvent.press(within(screen.getByTestId('modality-card-muay_thai')).getByRole('button', { name: 'Vermelha' }));
    // remove o Judô pelo card
    await fireEvent.press(screen.getByRole('button', { name: 'Remover Judô' }));
    expect(screen.queryByTestId('modality-card-judo')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-123');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-123');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso e a Política de Privacidade' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(mockPost.mock.calls[0][1].body.modalities).toEqual([
      { modality_id: 1, rank_id: 3, degree: null },
      { modality_id: 5, rank_id: 35, degree: null },
    ]);
  });

  it('não envia se uma modalidade marcada ficou sem graduação e avisa no card dela', async () => {
    await render(<Register />);
    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), '20051995');
    await fireEvent.press(screen.getByRole('button', { name: 'Jiu-Jitsu' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Taekwondo' }));
    await fireEvent.press(within(screen.getByTestId('modality-card-bjj')).getByRole('button', { name: 'Azul' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));
    const tkd = within(screen.getByTestId('modality-card-taekwondo'));
    expect(await tkd.findByText('Escolha a faixa em Taekwondo')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });
});
