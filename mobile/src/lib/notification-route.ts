import type { Href } from 'expo-router';

/** Para onde um aviso (da caixa de entrada ou do push) leva quando tocado. */
export function notificationHref(type: string | undefined, data: Record<string, unknown> | null | undefined): Href | null {
  const occurrenceId = typeof data?.occurrence_id === 'string' ? data.occurrence_id : null;
  const gymId = typeof data?.gym_id === 'string' ? data.gym_id : null;
  if (type === 'attendance_requested' && occurrenceId) return { pathname: '/manage/[id]', params: { id: occurrenceId } };
  if (occurrenceId) return { pathname: '/occurrence/[id]', params: { id: occurrenceId } };
  if (gymId) return { pathname: '/gym/[id]', params: { id: gymId } };
  return null;
}
