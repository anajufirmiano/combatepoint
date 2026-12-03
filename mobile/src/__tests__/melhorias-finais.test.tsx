import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { ExperienceLevelField } from '@/components/experience-level-field';
import { OpenMatTagPicker, OpenMatTags, VerifiedBadge, toggleOpenMatTag } from '@/components/gym/profile-extras';
import { PhotoGallery } from '@/components/photo-gallery';
import type { OpenMatTag } from '@/api/types';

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

describe('formato do open mat', () => {
  it('Gratuito e Taxa de visitante se excluem', () => {
    expect(toggleOpenMatTag(['kimono', 'free'], 'visitor_fee')).toEqual(['kimono', 'visitor_fee']);
    expect(toggleOpenMatTag(['visitor_fee'], 'free')).toEqual(['free']);
    expect(toggleOpenMatTag(['no_gi'], 'no_gi')).toEqual([]);
    expect(toggleOpenMatTag(['no_gi'], 'kimono')).toEqual(['no_gi', 'kimono']);
  });

  it('picker marca e desmarca', async () => {
    function Harness() {
      const [tags, setTags] = useState<OpenMatTag[]>([]);
      return (
        <>
          <OpenMatTagPicker value={tags} onChange={setTags} />
          <OpenMatTags tags={tags} />
        </>
      );
    }
    await render(<Harness />);
    await fireEvent.press(screen.getByRole('button', { name: 'Kimono' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Gratuito' }));
    expect(screen.getByRole('button', { name: 'Kimono' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('open-mat-tags')).toBeTruthy();
  });

  it('tags de leitura usam os nomes em português', async () => {
    await render(<OpenMatTags tags={['no_gi', 'visitor_fee']} />);
    expect(screen.getByText('No-Gi')).toBeTruthy();
    expect(screen.getByText('Taxa de visitante')).toBeTruthy();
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

describe('faixa / nível do atleta', () => {
  it('chip preenche e desmarca o campo', async () => {
    const onChange = jest.fn();
    await render(<ExperienceLevelField value="Faixa roxa" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Faixa preta' }));
    expect(onChange).toHaveBeenLastCalledWith('Faixa preta');
    await fireEvent.press(screen.getByRole('button', { name: 'Faixa roxa' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });
});
