import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

import type { AthleteProfile, UnlockedMilestone } from '@/api/types';
import { MilestoneModal } from '@/components/milestone-modal';
import { milestoneHeadline, milestoneShareText } from '@/lib/milestones';

const mockShareAsync = jest.fn().mockResolvedValue(undefined);
const mockIsAvailable = jest.fn().mockResolvedValue(true);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailable(),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));
const mockCapture = jest.fn().mockResolvedValue('file:///tmp/conquista.png');
jest.mock('react-native-view-shot', () => ({ captureRef: (...args: unknown[]) => mockCapture(...args) }));

const mockProfile = {
  user_id: 'u1',
  full_name: 'Ana Atleta',
  modalities: [
    {
      modality: { id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling' },
      rank: { id: 3, name: 'Roxa', sort_order: 3 },
      degree: 2,
      experience_months: null,
    },
  ],
} as unknown as AthleteProfile;
jest.mock('@/api/queries', () => ({ useAthleteProfile: () => ({ data: mockProfile }) }));

const fifth: UnlockedMilestone = {
  code: 'open_mats_5',
  title: '5 open mats',
  message: 'Cinco treinos fora de casa. O tatame já sabe seu nome.',
  checkin_count: 5,
  days_since_first_checkin: 30,
  unlocked_at: '2026-12-12T15:00:00Z',
};

describe('conquistas de check-in', () => {
  beforeEach(() => jest.clearAllMocks());

  it('frase principal no singular e no plural', () => {
    expect(milestoneHeadline(fifth)).toBe('Parabéns! Em 30 dias você completou 5 open mats');
    expect(milestoneHeadline({ checkin_count: 1, days_since_first_checkin: 1 })).toBe(
      'Parabéns! Em 1 dia você completou 1 open mat',
    );
    expect(milestoneShareText(fifth)).toContain('CombatePoint');
  });

  it('card mostra medalha, atleta com faixa e assinatura do CombatePoint', async () => {
    await render(<MilestoneModal milestone={fifth} onContinue={() => undefined} />);
    expect(screen.getByText('Parabéns! Em 30 dias você completou 5 open mats')).toBeTruthy();
    expect(screen.getByText('Ana Atleta')).toBeTruthy();
    expect(screen.getByText('Jiu-Jitsu · Roxa · 2 graus')).toBeTruthy();
    expect(screen.getByText('CombatePoint')).toBeTruthy();
    expect(screen.getByText('Conquista desbloqueada')).toBeTruthy();
  });

  it('compartilha a imagem do card pelo menu nativo', async () => {
    await render(<MilestoneModal milestone={fifth} onContinue={() => undefined} />);
    await fireEvent.press(screen.getByText('Compartilhar conquista'));
    await waitFor(() => expect(mockShareAsync).toHaveBeenCalled());
    expect(mockCapture).toHaveBeenCalled();
    expect(mockShareAsync.mock.calls[0][0]).toBe('file:///tmp/conquista.png');
    expect(mockShareAsync.mock.calls[0][1]).toMatchObject({ mimeType: 'image/png' });
  });

  it('sem compartilhamento de arquivo, cai para o texto', async () => {
    mockIsAvailable.mockResolvedValueOnce(false);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<MilestoneModal milestone={fifth} onContinue={() => undefined} />);
    await fireEvent.press(screen.getByText('Compartilhar conquista'));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ message: milestoneShareText(fifth) }));
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('Continuar fecha o modal', async () => {
    const onContinue = jest.fn();
    await render(<MilestoneModal milestone={fifth} onContinue={onContinue} />);
    await fireEvent.press(screen.getByText('Continuar'));
    expect(onContinue).toHaveBeenCalled();
  });

  it('sem conquista não mostra nada', async () => {
    await render(<MilestoneModal milestone={null} onContinue={() => undefined} />);
    expect(screen.queryByText('Compartilhar conquista')).toBeNull();
  });
});
