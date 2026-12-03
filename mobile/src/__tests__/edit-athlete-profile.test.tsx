import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { CATALOG as mockCatalog } from '@/test-utils/catalog';

import EditAthleteProfile from '@/app/settings/profile';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack }) }));
jest.mock('expo-location', () => ({}));
jest.mock('@/components/avatar-picker', () => ({ AvatarPicker: () => null }));

const mockSave = jest.fn((_body: Record<string, unknown>) => Promise.resolve({}));
const mockProfile = {
  data: {
    user_id: 'u1',
    full_name: 'Ana Júlia',
    avatar_url: null,
    avatar_id: null,
    birth_date: '1995-05-20',
    age: 31,
    sex: 'female',
    city: null,
    neighborhood: null,
    home_location: null,
    approx_weight_kg: null,
    bio: null,
    modalities: [
      {
        modality: { id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling' },
        rank: { id: 4, name: 'Marrom', sort_order: 8, min_age: 18, max_age: null },
        degree: 2,
        experience_months: null,
      },
    ],
  },
  isPending: false,
  isError: false,
};
jest.mock('@/api/queries', () => ({
  useAthleteProfile: () => mockProfile,
  useModalities: () => ({ data: mockCatalog, isPending: false, isError: false }),
  useSaveAthleteProfile: () => ({ mutateAsync: mockSave, isPending: false }),
}));

beforeEach(() => jest.clearAllMocks());

describe('Editar perfil do atleta', () => {
  it('mostra nascimento, sexo e a faixa com graus já salvos', async () => {
    await render(<EditAthleteProfile />);
    expect(screen.getByLabelText('Data de nascimento').props.value).toBe('20/05/1995');
    expect(screen.getByText('31 anos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Feminino' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('button', { name: 'Marrom' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('button', { name: '2' }).props.accessibilityState.selected).toBe(true);
  });

  it('salva com data, sexo e graduação', async () => {
    await render(<EditAthleteProfile />);
    await fireEvent.press(screen.getByRole('button', { name: 'Masculino' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Muay Thai' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Vermelha' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][0]).toMatchObject({
      birth_date: '1995-05-20',
      sex: 'male',
      modalities: [
        { modality_id: 1, rank_id: 4, degree: 2 },
        { modality_id: 5, rank_id: 35, degree: null },
      ],
    });
  });

  it('ao virar menor de idade, pede outra faixa em vez de salvar a marrom', async () => {
    await render(<EditAthleteProfile />);
    await fireEvent.changeText(screen.getByLabelText('Data de nascimento'), '10012016');
    expect(screen.queryByRole('button', { name: 'Marrom' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Escolha a faixa em Jiu-Jitsu.')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Laranja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][0]).toMatchObject({
      birth_date: '2016-01-10',
      modalities: [{ modality_id: 1, rank_id: 31, degree: null }],
    });
  });
});
