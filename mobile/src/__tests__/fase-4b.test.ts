import { notificationHref } from '@/lib/notification-route';
import { fitWithin } from '@/lib/upload';

jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));

describe('fitWithin', () => {
  it('mantém imagens que já cabem', () => {
    expect(fitWithin(800, 600, 1920)).toEqual({ width: 800, height: 600 });
  });
  it('reduz pelo maior lado mantendo a proporção', () => {
    expect(fitWithin(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 });
    expect(fitWithin(3000, 4000, 800)).toEqual({ width: 600, height: 800 });
  });
});

describe('notificationHref', () => {
  it('pedido de presença leva a academia para a gestão do treino', () => {
    expect(notificationHref('attendance_requested', { occurrence_id: 'o1', attendance_id: 'a1' })).toEqual({
      pathname: '/manage/[id]',
      params: { id: 'o1' },
    });
  });
  it('avisos de treino abrem o treino', () => {
    expect(notificationHref('attendance_approved', { occurrence_id: 'o1' })).toEqual({
      pathname: '/occurrence/[id]',
      params: { id: 'o1' },
    });
    expect(notificationHref('new_official_photos', { occurrence_id: 'o1', gym_id: 'g1' })).toEqual({
      pathname: '/occurrence/[id]',
      params: { id: 'o1' },
    });
  });
  it('só com a academia, abre a academia; sem nada, não navega', () => {
    expect(notificationHref('x', { gym_id: 'g1' })).toEqual({ pathname: '/gym/[id]', params: { id: 'g1' } });
    expect(notificationHref('occurrence_cancelled', { event_id: 'e1' })).toBeNull();
    expect(notificationHref(undefined, null)).toBeNull();
  });
});
