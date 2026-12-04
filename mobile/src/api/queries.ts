import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_MODALITIES } from './catalog';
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
    // Catálogo embutido: os botões aparecem na hora, mesmo sem internet. Com a data 0 ele
    // conta como antigo e é atualizado em segundo plano; se a API falhar, fica o embutido.
    initialData: DEFAULT_MODALITIES,
    initialDataUpdatedAt: 0,
    staleTime: 24 * 60 * 60 * 1000,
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

// ---------------------------------------------------------------- fotos, avisos e conta (Fase 4B)

export type PhotoTarget = { occurrenceId: string } | { gymId: string };

export const extraKeys = {
  photos: (t: PhotoTarget) => ['photos', 'occurrenceId' in t ? `o:${t.occurrenceId}` : `g:${t.gymId}`] as const,
  notifications: ['me', 'notifications'] as const,
  unread: ['me', 'notifications', 'unread'] as const,
  areas: ['me', 'notification-areas'] as const,
  blocks: ['me', 'blocks'] as const,
};

export function usePhotos(target: PhotoTarget) {
  return useQuery({
    queryKey: extraKeys.photos(target),
    queryFn: () =>
      'occurrenceId' in target
        ? unwrap(
            api.GET('/api/v1/occurrences/{occurrence_id}/photos', {
              params: { path: { occurrence_id: target.occurrenceId }, query: { limit: 60 } },
            }),
          )
        : unwrap(
            api.GET('/api/v1/gyms/{gym_id}/photos', {
              params: { path: { gym_id: target.gymId }, query: { limit: 60 } },
            }),
          ),
  });
}

export function useAddPhotos(target: PhotoTarget) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { media_ids: string[]; caption?: string | null }) =>
      'occurrenceId' in target
        ? unwrap(
            api.POST('/api/v1/occurrences/{occurrence_id}/photos', {
              params: { path: { occurrence_id: target.occurrenceId } },
              body,
            }),
          )
        : unwrap(api.POST('/api/v1/gyms/{gym_id}/photos', { params: { path: { gym_id: target.gymId } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['photos'] }),
  });
}

export function useDeletePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (photoId: string) =>
      unwrap(api.DELETE('/api/v1/photos/{photo_id}', { params: { path: { photo_id: photoId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['photos'] }),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: extraKeys.notifications,
    queryFn: () => unwrap(api.GET('/api/v1/me/notifications', { params: { query: { limit: 50 } } })),
  });
}

/** Contador de não lidas: atualiza sozinho a cada minuto enquanto o app está aberto. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: extraKeys.unread,
    queryFn: () => unwrap(api.GET('/api/v1/me/notifications/unread-count')),
    select: (d) => d.unread_count,
    refetchInterval: 60_000,
    enabled,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { ids?: string[]; all?: boolean }) =>
      unwrap(api.POST('/api/v1/me/notifications/read', { body: { ids: body.ids ?? [], all: body.all ?? false } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: extraKeys.notifications }),
  });
}

export function useNotificationAreas() {
  return useQuery({
    queryKey: extraKeys.areas,
    queryFn: () => unwrap(api.GET('/api/v1/me/notification-areas')),
  });
}

export function useSaveArea(areaId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: import('./types').NotificationAreaIn) =>
      areaId
        ? unwrap(api.PATCH('/api/v1/me/notification-areas/{area_id}', { params: { path: { area_id: areaId } }, body }))
        : unwrap(api.POST('/api/v1/me/notification-areas', { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: extraKeys.areas }),
  });
}

export function useAreaAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active?: boolean }) => {
      const params = { path: { area_id: id } };
      return active === undefined
        ? unwrap(api.DELETE('/api/v1/me/notification-areas/{area_id}', { params }))
        : unwrap(api.PATCH('/api/v1/me/notification-areas/{area_id}', { params, body: { is_active: active } }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: extraKeys.areas }),
  });
}

export function useBlocks() {
  return useQuery({ queryKey: extraKeys.blocks, queryFn: () => unwrap(api.GET('/api/v1/me/blocks')) });
}

/** Bloquear ou desbloquear: some das fotos e listas dos dois lados. */
export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, block }: { userId: string; block: boolean }) =>
      unwrap(
        block
          ? api.POST('/api/v1/me/blocks', { body: { user_id: userId } })
          : api.DELETE('/api/v1/me/blocks/{user_id}', { params: { path: { user_id: userId } } }),
      ),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: extraKeys.blocks }),
        qc.invalidateQueries({ queryKey: ['photos'] }),
        qc.invalidateQueries({ queryKey: ['occurrences'] }),
      ]),
  });
}

export function useReport() {
  return useMutation({
    mutationFn: (body: { target_type: import('./types').ReportTarget; target_id: string; reason: string }) =>
      unwrap(api.POST('/api/v1/reports', { body })),
  });
}

export function useSaveAthleteProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: import('./types').AthleteProfileIn) => unwrap(api.PUT('/api/v1/me/athlete-profile', { body })),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.athleteProfile }),
        qc.invalidateQueries({ queryKey: ['occurrences'] }),
      ]),
  });
}

export function useUpdateGym(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: import('./types').GymUpdate) =>
      unwrap(api.PATCH('/api/v1/gyms/{gym_id}', { params: { path: { gym_id: gymId } }, body })),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.myGyms }),
        qc.invalidateQueries({ queryKey: ['gyms'] }),
        qc.invalidateQueries({ queryKey: ['occurrences'] }),
      ]),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (password: string) => unwrap(api.POST('/api/v1/me/delete', { body: { password } })),
  });
}

// ---------------------------------------------------------------- academias e ranking

export type DirectoryQuery = {
  q?: string;
  lat?: number;
  lng?: number;
  sort?: 'distance' | 'name';
  modality_id?: number;
  favorites?: boolean;
  open_today?: boolean;
  tz?: string;
  limit?: number;
};

export const directoryKeys = {
  all: ['gyms', 'directory'] as const,
  list: (q: DirectoryQuery) => ['gyms', 'directory', q] as const,
  lookup: (q: string) => ['gyms', 'lookup', q] as const,
  ranking: (kind: 'athletes' | 'gyms', period: 'month' | 'all', month?: string) =>
    ['ranking', kind, period, month ?? 'atual'] as const,
};

export function useGymDirectory(query: DirectoryQuery, enabled = true) {
  return useQuery({
    queryKey: directoryKeys.list(query),
    queryFn: () => unwrap(api.GET('/api/v1/gyms/directory', { params: { query } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Autocomplete público do cadastro ("Academia que frequenta"). */
export function useGymLookup(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: directoryKeys.lookup(term),
    queryFn: () => unwrap(api.GET('/api/v1/gyms/lookup', { params: { query: { q: term } } })),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** `month` = "AAAA-MM" para meses anteriores; sem ele, o mês atual. */
export function useAthleteRanking(period: 'month' | 'all', enabled = true, month?: string) {
  const query = period === 'month' && month ? { period, month } : { period };
  return useQuery({
    queryKey: directoryKeys.ranking('athletes', period, period === 'month' ? month : undefined),
    queryFn: () => unwrap(api.GET('/api/v1/ranking/athletes', { params: { query } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useGymRanking(period: 'month' | 'all', enabled = true, month?: string) {
  const query = period === 'month' && month ? { period, month } : { period };
  return useQuery({
    queryKey: directoryKeys.ranking('gyms', period, period === 'month' ? month : undefined),
    queryFn: () => unwrap(api.GET('/api/v1/ranking/gyms', { params: { query } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}
