import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from './client';
import type { LatLng } from './types';

export const keys = {
  modalities: ['catalog', 'modalities'] as const,
  equipment: ['catalog', 'equipment'] as const,
  search: (q: object) => ['occurrences', 'search', q] as const,
  map: (q: object) => ['occurrences', 'map', q] as const,
  occurrence: (id: string) => ['occurrences', id] as const,
  attendees: (id: string) => ['occurrences', id, 'attendees'] as const,
  myAttendances: (scope: 'upcoming' | 'past') => ['me', 'attendances', scope] as const,
  favorites: ['me', 'favorites'] as const,
  athleteProfile: ['me', 'athlete-profile'] as const,
  myGyms: ['me', 'gyms'] as const,
  gym: (id: string) => ['gyms', id] as const,
  gymEvents: (id: string) => ['gyms', id, 'events'] as const,
};

export function useModalities() {
  return useQuery({
    queryKey: keys.modalities,
    queryFn: () => unwrap(api.GET('/api/v1/catalog/modalities')),
    staleTime: Infinity,
  });
}

export type SearchQuery = {
  lat?: number;
  lng?: number;
  bbox?: string;
  radius_km?: number;
  date_from?: string;
  date_to?: string;
  modality_ids?: number[];
  training_types?: ('open_mat' | 'open_sparring' | 'randori_interclub' | 'joint_training')[];
  levels?: ('beginner' | 'intermediate' | 'advanced' | 'all_levels')[];
  price_type?: 'free' | 'day_use';
  shift?: 'morning' | 'afternoon' | 'evening';
  tz?: string;
  gym_id?: string;
  limit?: number;
};

export function useOccurrenceSearch(query: SearchQuery, enabled = true) {
  return useQuery({
    queryKey: keys.search(query),
    queryFn: () => unwrap(api.GET('/api/v1/occurrences/search', { params: { query } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useMapPins(query: SearchQuery, enabled = true) {
  return useQuery({
    queryKey: keys.map(query),
    queryFn: () => unwrap(api.GET('/api/v1/occurrences/map', { params: { query } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useOccurrence(id: string, from?: LatLng) {
  return useQuery({
    queryKey: keys.occurrence(id),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/occurrences/{occurrence_id}', {
          params: { path: { occurrence_id: id }, query: from ? { lat: from.lat, lng: from.lng } : {} },
        }),
      ),
  });
}

export function useAttendees(id: string) {
  return useQuery({
    queryKey: keys.attendees(id),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/occurrences/{occurrence_id}/attendees', {
          params: { path: { occurrence_id: id } },
        }),
      ),
  });
}

export function useMyAttendances(scope: 'upcoming' | 'past', enabled = true) {
  return useQuery({
    queryKey: keys.myAttendances(scope),
    queryFn: () => unwrap(api.GET('/api/v1/me/attendances', { params: { query: { scope } } })),
    enabled,
  });
}

export function useFavorites(enabled = true) {
  return useQuery({
    queryKey: keys.favorites,
    queryFn: () => unwrap(api.GET('/api/v1/me/favorites')),
    enabled,
  });
}

export function useAthleteProfile(enabled = true) {
  return useQuery({
    queryKey: keys.athleteProfile,
    queryFn: () => unwrap(api.GET('/api/v1/me/athlete-profile')),
    enabled,
  });
}

export function useMyGyms(enabled = true) {
  return useQuery({
    queryKey: keys.myGyms,
    queryFn: () => unwrap(api.GET('/api/v1/me/gyms')),
    enabled,
  });
}

export function useGym(id: string) {
  return useQuery({
    queryKey: keys.gym(id),
    queryFn: () => unwrap(api.GET('/api/v1/gyms/{gym_id}', { params: { path: { gym_id: id } } })),
  });
}

export function useGymEvents(id: string | undefined) {
  return useQuery({
    queryKey: keys.gymEvents(id ?? ''),
    queryFn: () =>
      unwrap(api.GET('/api/v1/gyms/{gym_id}/events', { params: { path: { gym_id: id! } } })),
    enabled: !!id,
  });
}

// ---------------------------------------------------------------- mutações

/** Depois de mudar presença, tudo que mostra contagem/estado do treino é recarregado. */
function useInvalidateOccurrence() {
  const qc = useQueryClient();
  return (id: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.occurrence(id) }),
      qc.invalidateQueries({ queryKey: ['me', 'attendances'] }),
      qc.invalidateQueries({ queryKey: ['occurrences', 'search'] }),
      qc.invalidateQueries({ queryKey: ['occurrences', 'map'] }),
    ]);
}

export function useAttend(occurrenceId: string) {
  const invalidate = useInvalidateOccurrence();
  return useMutation({
    mutationFn: (body: { equipment_ack: boolean; message?: string | null }) =>
      unwrap(
        api.POST('/api/v1/occurrences/{occurrence_id}/attendance', {
          params: { path: { occurrence_id: occurrenceId } },
          body,
        }),
      ),
    onSuccess: () => invalidate(occurrenceId),
  });
}

export function useCancelAttendance(occurrenceId: string) {
  const invalidate = useInvalidateOccurrence();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE('/api/v1/occurrences/{occurrence_id}/attendance', {
          params: { path: { occurrence_id: occurrenceId } },
        }),
      ),
    onSuccess: () => invalidate(occurrenceId),
  });
}

export function useToggleFavorite(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (favorite: boolean) => {
      const opts = { params: { path: { gym_id: gymId } } };
      return unwrap(
        favorite
          ? api.PUT('/api/v1/gyms/{gym_id}/favorite', opts)
          : api.DELETE('/api/v1/gyms/{gym_id}/favorite', opts),
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.favorites }),
  });
}

// ---------------------------------------------------------------- academia (Fase 4A)

export const gymKeys = {
  agenda: ['me', 'gym-agenda'] as const,
  event: (id: string) => ['events', id] as const,
  checkinCode: (occurrenceId: string) => ['occurrences', occurrenceId, 'checkin-code'] as const,
};

export function useEquipment() {
  return useQuery({
    queryKey: keys.equipment,
    queryFn: () => unwrap(api.GET('/api/v1/catalog/equipment')),
    staleTime: Infinity,
  });
}

export function useGymAgenda(enabled = true) {
  return useQuery({
    queryKey: gymKeys.agenda,
    queryFn: () => unwrap(api.GET('/api/v1/me/gym-agenda', { params: { query: { days: 30 } } })),
    enabled,
  });
}

export function useEvent(id: string | undefined) {
  return useQuery({
    queryKey: gymKeys.event(id ?? ''),
    queryFn: () => unwrap(api.GET('/api/v1/events/{event_id}', { params: { path: { event_id: id! } } })),
    enabled: !!id,
  });
}

export function useCheckinCode(occurrenceId: string) {
  return useQuery({
    queryKey: gymKeys.checkinCode(occurrenceId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/occurrences/{occurrence_id}/checkin-code', {
          params: { path: { occurrence_id: occurrenceId } },
        }),
      ),
  });
}

/** Tudo que a academia vê sobre seus treinos: recarregado após qualquer gestão. */
function useInvalidateGym() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: gymKeys.agenda }),
      qc.invalidateQueries({ queryKey: ['gyms'] }),
      qc.invalidateQueries({ queryKey: ['events'] }),
      qc.invalidateQueries({ queryKey: ['occurrences'] }),
    ]);
}

export function useCreateEvent(gymId: string | undefined) {
  const invalidate = useInvalidateGym();
  return useMutation({
    mutationFn: (body: import('./types').EventCreate) =>
      unwrap(api.POST('/api/v1/gyms/{gym_id}/events', { params: { path: { gym_id: gymId! } }, body })),
    onSuccess: invalidate,
  });
}

export function useUpdateEvent(eventId: string) {
  const invalidate = useInvalidateGym();
  return useMutation({
    mutationFn: (body: import('./types').EventUpdate) =>
      unwrap(api.PATCH('/api/v1/events/{event_id}', { params: { path: { event_id: eventId } }, body })),
    onSuccess: invalidate,
  });
}

export function useEventAction(eventId: string) {
  const invalidate = useInvalidateGym();
  return useMutation({
    mutationFn: (action: 'publish' | 'cancel') => {
      const opts = { params: { path: { event_id: eventId } } };
      return unwrap(
        action === 'publish'
          ? api.POST('/api/v1/events/{event_id}/publish', opts)
          : api.POST('/api/v1/events/{event_id}/cancel', opts),
      );
    },
    onSuccess: invalidate,
  });
}

export function useCancelOccurrence(occurrenceId: string) {
  const invalidate = useInvalidateGym();
  return useMutation({
    mutationFn: (reason: string | null) =>
      unwrap(
        api.POST('/api/v1/occurrences/{occurrence_id}/cancel', {
          params: { path: { occurrence_id: occurrenceId } },
          body: { reason },
        }),
      ),
    onSuccess: invalidate,
  });
}

export type AttendeeAction = 'approve' | 'reject' | 'remove' | 'check-in';

export function useAttendeeAction() {
  const invalidate = useInvalidateGym();
  return useMutation({
    mutationFn: ({ attendanceId, action, reason }: { attendanceId: string; action: AttendeeAction; reason?: string | null }) => {
      const params = { path: { attendance_id: attendanceId } };
      switch (action) {
        case 'approve':
          return unwrap(api.POST('/api/v1/attendances/{attendance_id}/approve', { params }));
        case 'reject':
          return unwrap(api.POST('/api/v1/attendances/{attendance_id}/reject', { params, body: { reason: reason ?? null } }));
        case 'remove':
          return unwrap(api.POST('/api/v1/attendances/{attendance_id}/remove', { params, body: { reason: reason ?? null } }));
        case 'check-in':
          return unwrap(api.POST('/api/v1/attendances/{attendance_id}/check-in', { params }));
      }
    },
    onSuccess: invalidate,
  });
}

/** Check-in do atleta lendo o QR da academia (o backend confere código e distância). */
export function useQrCheckIn(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; location: LatLng | null }) =>
      unwrap(
        api.POST('/api/v1/occurrences/{occurrence_id}/check-in', {
          params: { path: { occurrence_id: occurrenceId } },
          body: { method: 'qr_code', code: body.code, location: body.location },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['me', 'attendances'] }),
        qc.invalidateQueries({ queryKey: keys.occurrence(occurrenceId) }),
      ]),
  });
}
