import { router } from 'expo-router';
import { useEffect } from 'react';

import { onPushTapped, registerForPush } from '@/lib/push';

/** Com a sessão pronta: registra o aparelho para push e abre a tela do aviso tocado. */
export function PushBridge() {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void registerForPush();
    void onPushTapped((href) => router.push(href)).then((c) => {
      if (cancelled) c();
      else cleanup = c;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);
  return null;
}
