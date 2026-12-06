import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type { Href } from 'expo-router';
import { Platform } from 'react-native';

import { api } from '@/api/client';
import { notificationHref } from '@/lib/notification-route';
import { colors } from '@/lib/theme';

/**
 * Push do CombatePoint.
 *
 * O Expo Go no Android não recebe push desde o SDK 53, e um build sem o
 * projectId do EAS não consegue gerar token. Nesses casos tudo aqui vira um
 * no-op silencioso: a caixa de entrada continua funcionando normalmente.
 */
const inExpoGoAndroid = Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

export const pushAvailable = !inExpoGoAndroid && Device.isDevice && !!projectId;

let registeredToken: string | null = null;

async function load() {
  return pushAvailable ? await import('expo-notifications') : null;
}

/** Pede permissão, gera o token e registra no servidor. Devolve o token ou null. */
export async function registerForPush(): Promise<string | null> {
  try {
    const N = await load();
    if (!N) return null;
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', {
        name: 'Avisos',
        importance: N.AndroidImportance.HIGH,
        lightColor: colors.primary,
      });
    }
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const token = (await N.getExpoPushTokenAsync({ projectId })).data;
    await api.POST('/api/v1/me/push-devices', {
      body: { expo_push_token: token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
    });
    registeredToken = token;
    return token;
  } catch {
    return null;
  }
}

/** Ao sair da conta, o aparelho deixa de receber avisos dela. */
export async function unregisterPush(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  await api.DELETE('/api/v1/me/push-devices', { body: { expo_push_token: token } }).catch(() => undefined);
}

/** Toque num push: chama `open` com a tela certa. Devolve a função que remove o ouvinte. */
export async function onPushTapped(open: (href: Href) => void): Promise<() => void> {
  try {
    const N = await load();
    if (!N) return () => undefined;
    const handle = (r: { notification: { request: { content: { data?: Record<string, unknown> | null } } } }) => {
      const data = r.notification.request.content.data ?? {};
      const href = notificationHref(typeof data.type === 'string' ? data.type : undefined, data);
      if (href) open(href);
    };
    const last = await N.getLastNotificationResponseAsync().catch(() => null);
    if (last) handle(last);
    const sub = N.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  } catch {
    // Push nunca pode derrubar o app (ex.: Android sem google-services.json).
    return () => undefined;
  }
}
