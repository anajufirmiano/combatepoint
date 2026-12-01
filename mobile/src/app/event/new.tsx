import { useRouter } from 'expo-router';
import { useState } from 'react';

import { errorMessage } from '@/api/client';
import { useCreateEvent, useMyGyms } from '@/api/queries';
import { EventWizard } from '@/components/event-wizard';
import { EmptyState, ErrorState, Loading } from '@/components/ui';
import { defaultForm, toCreatePayload } from '@/lib/event-form';

export default function NewEvent() {
  const router = useRouter();
  const gyms = useMyGyms();
  const gym = gyms.data?.[0];
  const create = useCreateEvent(gym?.id);
  const [initial] = useState(() => defaultForm());

  if (gyms.isPending) return <Loading />;
  if (gyms.isError) return <ErrorState message={errorMessage(gyms.error)} onRetry={() => gyms.refetch()} />;
  if (!gym) return <EmptyState title="Cadastre a academia primeiro" />;

  return (
    <EventWizard
      gym={gym}
      initial={initial}
      mode="create"
      onSubmit={async (form, publish) => {
        await create.mutateAsync(toCreatePayload(form, publish));
        router.back();
      }}
    />
  );
}
