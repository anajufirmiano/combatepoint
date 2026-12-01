import { unregisterPush } from '@/lib/push';
import { useSession } from '@/stores/session';

/** Sai da conta: primeiro desliga o push deste aparelho (precisa do token ainda válido). */
export async function signOutAndUnregister(): Promise<void> {
  await unregisterPush();
  await useSession.getState().signOut();
}
