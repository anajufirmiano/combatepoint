import { isChild, isFullName, isMinor, registerBody, registerSchema } from '@/lib/auth-forms';
import { exportFileName } from '@/lib/data-export';

jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('@/api/client', () => ({ api: {}, unwrap: jest.fn() }));

const year = new Date().getFullYear();
const athlete = {
  role: 'athlete' as const,
  email: 'ana@example.com',
  password: 'senha-forte-123',
  confirm: 'senha-forte-123',
  accept_terms: true,
  full_name: 'Criança Teste',
  sex: 'female' as const,
  modalities: [{ modality_id: 1, rank_id: 1, degree: null }],
};
const messages = (v: object) => registerSchema.safeParse(v).error?.issues.map((i) => i.message) ?? [];

describe('idade no cadastro (LGPD art. 14)', () => {
  it('separa criança (< 12) de adolescente (12 a 17)', () => {
    expect(isChild(`10/01/${year - 9}`)).toBe(true);
    expect(isChild(`10/01/${year - 14}`)).toBe(false);
    expect(isMinor(`10/01/${year - 14}`)).toBe(true);
    expect(isMinor(`10/01/${year - 30}`)).toBe(false);
  });

  it('criança: o responsável dá o consentimento e informa o nome completo', () => {
    const child = { ...athlete, birth: `10/01/${year - 9}`, guardian_consent: true };
    expect(messages(child)).toContain('Informe o nome completo do pai, mãe ou responsável');
    expect(messages({ ...child, guardian_name: 'Maria' })).toContain('Informe o nome completo do pai, mãe ou responsável');
    expect(registerSchema.safeParse({ ...child, guardian_name: 'Maria Souza' }).success).toBe(true);
    expect(registerBody({ ...child, guardian_name: ' Maria Souza ' }, { lat: 0, lng: 0 })).toMatchObject({
      guardian_consent: true,
      guardian_name: 'Maria Souza',
    });
  });

  it('adolescente não precisa informar o nome do responsável', () => {
    const teen = { ...athlete, birth: `10/01/${year - 14}`, guardian_consent: true };
    expect(registerSchema.safeParse(teen).success).toBe(true);
    expect(registerBody(teen, { lat: 0, lng: 0 })).not.toHaveProperty('guardian_name');
  });

  it('academia: quem cadastra declara ter 18 anos ou mais', () => {
    const gym = {
      role: 'gym' as const,
      email: 'dono@example.com',
      password: 'senha-forte-123',
      confirm: 'senha-forte-123',
      accept_terms: true,
      gym_name: 'Leão BJJ',
      street: 'Rua 1',
      neighborhood: 'Centro',
      city: 'Rio',
      state: 'RJ',
      modality_ids: [1],
    };
    expect(messages(gym)).toContain('Para cadastrar uma academia, você precisa ter 18 anos ou mais');
    expect(registerSchema.safeParse({ ...gym, adult_declaration: true }).success).toBe(true);
    expect(registerBody({ ...gym, adult_declaration: true }, { lat: 0, lng: 0 })).toMatchObject({ adult_declaration: true });
  });

  it('nome completo pede nome e sobrenome', () => {
    expect(isFullName('  Maria   Souza ')).toBe(true);
    expect(isFullName('Maria')).toBe(false);
    expect(isFullName(null)).toBe(false);
  });
});

describe('baixar meus dados (LGPD art. 18)', () => {
  it('nomeia o arquivo com a data do dia', () => {
    expect(exportFileName(new Date('2026-12-05T15:00:00Z'))).toBe('combatepoint-meus-dados-2026-12-05.json');
  });
});
