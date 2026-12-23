import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { VerifiedBadge } from '@/components/gym/profile-extras';
import { VisitorFeeCard, VisitorFeePicker } from '@/components/gym/visitor-fee';
import { PhotoGallery } from '@/components/photo-gallery';
import {
  ageFromText,
  ageOn,
  allowsDegrees,
  formatGraduation,
  keepValidGraduation,
  maskBirthDate,
  parseBirthDate,
  ranksForAge,
} from '@/lib/grading';
import { EMPTY_VISITOR_FEE, type VisitorFeeValue, feeFromGym, feeSummary, feeToBody, parseReais } from '@/lib/visitor-fee';
import { CATALOG } from '@/test-utils/catalog';

const mockSetString = jest.fn((_text: string) => Promise.resolve(true));
jest.mock('expo-clipboard', () => ({ setStringAsync: (s: string) => mockSetString(s) }));

const mockPhoto = (id: string, userId: string) => ({
  id,
  url: `https://cdn/${id}.jpg`,
  width: 100,
  height: 100,
  caption: null,
  kind: 'athlete',
  gym_id: 'g1',
  occurrence_id: 'o1',
  created_at: '2026-12-05T10:00:00-03:00',
  author: { user_id: userId, name: userId === 'me' ? 'Eu' : 'Outra pessoa', avatar_url: null },
});
let mockItems: ReturnType<typeof mockPhoto>[] = [];
const mockPhotosResult = { get data() { return { items: mockItems, next_cursor: null }; }, isPending: false };
const mockMutation = { mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false };

jest.mock('@/api/queries', () => ({
  usePhotos: () => mockPhotosResult,
  useAddPhotos: () => mockMutation,
  useDeletePhoto: () => mockMutation,
  useReport: () => mockMutation,
  useBlockUser: () => mockMutation,
}));
const mockUser = { id: 'me', role: 'athlete' };
jest.mock('@/stores/session', () => ({
  useSession: (sel: (s: { user: typeof mockUser }) => unknown) => sel({ user: mockUser }),
}));

const mural = (canAdd = true) => (
  <PhotoGallery target={{ occurrenceId: 'o1' }} ownerUserId="" canAdd={canAdd} maxPerUser={3} title="Mural do Treino" emptyText="Vazio" />
);

describe('Mural do Treino', () => {
  it('mostra quantas fotos ainda dá para postar', async () => {
    mockItems = [mockPhoto('a', 'me'), mockPhoto('b', 'other'), mockPhoto('c', 'other')];
    await render(mural());
    expect(screen.getByText('Mural do Treino')).toBeTruthy();
    expect(screen.getByText('Até 3 fotos por pessoa. Você ainda pode postar 2.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Adicionar fotos' })).toBeTruthy();
  });

  it('esconde o botão quando a pessoa já postou 3', async () => {
    mockItems = [mockPhoto('a', 'me'), mockPhoto('b', 'me'), mockPhoto('c', 'me')];
    await render(mural());
    expect(screen.queryByRole('button', { name: 'Adicionar fotos' })).toBeNull();
    expect(screen.getByText(/Você já postou 3 fotos neste mural/)).toBeTruthy();
  });

  it('sem check-in não mostra cota nem botão', async () => {
    mockItems = [];
    await render(mural(false));
    expect(screen.queryByRole('button', { name: 'Adicionar fotos' })).toBeNull();
    expect(screen.queryByText(/fotos por pessoa/)).toBeNull();
    expect(screen.getByText('Vazio')).toBeTruthy();
  });

  it('autor vê a lixeira ao abrir a própria foto', async () => {
    mockItems = [mockPhoto('a', 'me')];
    await render(mural());
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Foto de Eu' }));
    expect(screen.getByRole('button', { name: 'Apagar foto' })).toBeTruthy();
  });

  it('academia anfitriã vê a opção de tirar a foto de outra pessoa', async () => {
    mockItems = [mockPhoto('b', 'other')];
    await render(<PhotoGallery target={{ occurrenceId: 'o1' }} ownerUserId="me" canAdd maxPerUser={3} emptyText="" />);
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Foto de Outra pessoa' }));
    expect(screen.getByRole('button', { name: 'Ocultar foto' })).toBeTruthy();
  });
});

const mod = (slug: string) => CATALOG.find((m) => m.slug === slug)!;
const names = (slug: string, age: number) => ranksForAge(mod(slug), age).map((r) => r.name);

describe('graduação por modalidade e idade', () => {
  it('data de nascimento: máscara, validação e idade', () => {
    expect(maskBirthDate('20051995')).toBe('20/05/1995');
    expect(maskBirthDate('2005')).toBe('20/05');
    expect(parseBirthDate('20/05/1995')).toBe('1995-05-20');
    expect(parseBirthDate('31/02/2000')).toBeNull();
    expect(ageOn('2010-12-04', new Date(2026, 11, 3))).toBe(15);
    expect(ageOn('2010-12-03', new Date(2026, 11, 3))).toBe(16);
    expect(ageFromText('01/01/2999')).toBeNull();
  });

  it('Jiu-Jitsu: infantil até 15, juvenil 16–17, adulto 18+ com graus', () => {
    expect(names('bjj', 15)).toEqual(['Branca', 'Cinza', 'Amarela', 'Laranja', 'Verde']);
    expect(names('bjj', 16)).toEqual(['Branca', 'Azul', 'Roxa']);
    expect(names('bjj', 18)).toEqual(['Branca', 'Azul', 'Roxa', 'Marrom', 'Preta']);
    expect(allowsDegrees(mod('bjj'), 17)).toBe(false);
    expect(allowsDegrees(mod('bjj'), 18)).toBe(true);
  });

  it('Luta Livre: infantil até 15; 16+ com graus', () => {
    expect(names('luta_livre', 12)).toEqual(['Branca', 'Amarela', 'Laranja', 'Verde']);
    expect(names('luta_livre', 16)).toEqual(['Branca', 'Azul', 'Roxa', 'Marrom', 'Preta']);
    expect(allowsDegrees(mod('luta_livre'), 16)).toBe(true);
  });

  it('Judô: roxa 12+, marrom 14+, preta 16+', () => {
    expect(names('judo', 11)).not.toContain('Roxa');
    expect(names('judo', 12)).toContain('Roxa');
    expect(names('judo', 13)).not.toContain('Marrom');
    expect(names('judo', 15)).not.toContain('Preta');
    expect(names('judo', 16)).toContain('Preta');
    expect(allowsDegrees(mod('judo'), 30)).toBe(false);
  });

  it('troca de idade limpa a faixa que não vale mais', () => {
    expect(keepValidGraduation(mod('bjj'), 10, { rank_id: 4, degree: 2 })).toEqual({ rank_id: null, degree: null });
    expect(keepValidGraduation(mod('bjj'), 17, { rank_id: 3, degree: 2 })).toEqual({ rank_id: 3, degree: null });
    expect(keepValidGraduation(mod('bjj'), 30, { rank_id: 3, degree: 2 })).toEqual({ rank_id: 3, degree: 2 });
  });

  it('texto da graduação', () => {
    expect(formatGraduation({ rank: { id: 3, name: 'Roxa', sort_order: 7 }, degree: 2, experience_months: null })).toBe('Roxa · 2 graus');
    expect(formatGraduation({ rank: { id: 3, name: 'Roxa', sort_order: 7 }, degree: 1, experience_months: null })).toBe('Roxa · 1 grau');
    expect(formatGraduation({ rank: null, degree: null, experience_months: 18 })).toBe('1 ano');
  });
});

describe('taxa de visitante', () => {
  it('converte valor e monta o corpo da API', () => {
    expect(parseReais('R$ 25,00')).toBe(2500);
    expect(parseReais('1.250,5')).toBe(125050);
    expect(parseReais('5.50')).toBe(550);
    expect(parseReais('R$ 25.50')).toBe(2550);
    expect(parseReais('0')).toBe(0);
    expect(parseReais('')).toBeNull();
    expect(parseReais('1,000.50')).toBeNull();
    expect(parseReais('abc')).toBeNull();
    const paid: VisitorFeeValue = { kind: 'paid', amount: '25', payment: 'pix_before', pixKey: ' chave ' };
    expect(feeToBody(paid)).toEqual({ visitor_fee: 'paid', visitor_fee_cents: 2500, visitor_fee_payment: 'pix_before', pix_key: 'chave' });
    expect(feeToBody({ ...paid, kind: 'free' })).toEqual({ visitor_fee: 'free', visitor_fee_cents: null, visitor_fee_payment: null, pix_key: null });
    expect(feeFromGym({ visitor_fee: 'paid', visitor_fee_cents: 2550 }).amount).toBe('25,50');
    expect(feeSummary({ visitor_fee: 'paid', visitor_fee_cents: 2500, visitor_fee_payment: 'on_site' })).toBe(
      'Taxa de visitante: R$ 25,00 · Paga na hora',
    );
  });

  it('só mostra valor, pagamento e Pix com taxa; sem Kimono/No-Gi', async () => {
    function Harness() {
      const [v, setV] = useState(EMPTY_VISITOR_FEE);
      return <VisitorFeePicker value={v} onChange={setV} />;
    }
    await render(<Harness />);
    expect(screen.queryByText('Kimono')).toBeNull();
    expect(screen.queryByLabelText('Valor da taxa (opcional)')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Com taxa de visitante' }));
    expect(screen.getByLabelText('Valor da taxa (opcional)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Paga na hora' })).toBeTruthy();
    expect(screen.getByLabelText('Chave Pix da academia (opcional)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Valor da taxa (opcional)'), 'vinte');
    expect(screen.getByText('Valor inválido. Ex.: 25,00')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Gratuito' }));
    expect(screen.queryByLabelText('Chave Pix da academia (opcional)')).toBeNull();
  });

  it('card copia a chave Pix, sem pagamento dentro do app', async () => {
    await render(
      <VisitorFeeCard fee={{ visitor_fee: 'paid', visitor_fee_cents: 2500, visitor_fee_payment: 'pix_before', pix_key: 'pix@leao.com' }} />,
    );
    expect(screen.getByText('Taxa de visitante')).toBeTruthy();
    expect(screen.getByText('R$ 25,00')).toBeTruthy();
    expect(screen.getByText('Pague antes, por Pix direto para a academia.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Copiar chave Pix' }));
    expect(mockSetString).toHaveBeenCalledWith('pix@leao.com');
    expect(screen.getByText('Copiada')).toBeTruthy();
  });

  it('gratuito e não informado', async () => {
    await render(<VisitorFeeCard fee={{ visitor_fee: 'free' }} />);
    expect(screen.getByText('Gratuito para visitantes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copiar chave Pix' })).toBeNull();
    await render(<VisitorFeeCard fee={{ visitor_fee: null }} />);
    expect(screen.queryByTestId('visitor-fee-card')).toBeNull();
  });

  it('pagar na hora não mostra botão sem chave', async () => {
    await render(<VisitorFeeCard fee={{ visitor_fee: 'paid', visitor_fee_payment: 'on_site' }} />);
    expect(screen.getByText('Pague na hora, direto na academia.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copiar chave Pix' })).toBeNull();
  });
});

describe('selo de academia verificada', () => {
  it('só aparece quando is_verified é true', async () => {
    await render(<VerifiedBadge verified={false} />);
    expect(screen.queryByLabelText('Academia Verificada')).toBeNull();
    await render(<VerifiedBadge verified />);
    expect(screen.getByLabelText('Academia Verificada')).toBeTruthy();
    expect(screen.getByText('Verificada')).toBeTruthy();
  });
});
