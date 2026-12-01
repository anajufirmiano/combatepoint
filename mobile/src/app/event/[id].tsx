import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { errorMessage } from '@/api/client';
import { useEvent, useEventAction, useMyGyms, useUpdateEvent } from '@/api/queries';
import { EventWizard } from '@/components/event-wizard';
import { EmptyState, ErrorState, Loading } from '@/components/ui';
import { formFromEvent, toUpdatePayload } from '@/lib/event-form';

export default function EditEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const event = useEvent(id);
  const gyms = useMyGyms();
  const update = useUpdateEvent(id);
  const action = useEventAction(id);
  const original = useMemo(() => (event.data ? formFromEvent(event.data) : null), [event.data]);
  const gym = gyms.data?.find((g) => g.id === event.data?.gym.id);

  if (event.isPending || gyms.isPending) return <Loading />;
  if (event.isError) return <ErrorState message={errorMessage(event.error)} onRetry={() => event.refetch()} />;
  if (!gym || !original) return <EmptyState title="Este treino não é da sua academia" />;
  if (event.data.status === 'cancelled') return <EmptyState title="Treino cancelado" message="Treinos cancelados não podem ser editados." />;

  return (
    <>
      <Stack.Screen options={{ title: 'Editar treino' }} />
      <EventWizard
        gym={gym}
        initial={original}
        mode="edit"
        isDraft={event.data.status === 'draft'}
        onSubmit={async (form, publish) => {
          await update.mutateAsync(toUpdatePayload(form, original));
          if (publish) await action.mutateAsync('publish');
          router.back();
        }}
      />
    </>
  );
}
