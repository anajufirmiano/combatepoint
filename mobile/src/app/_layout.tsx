import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { AnimatedSplash } from '@/components/animated-splash';
import { PushBridge } from '@/components/push-bridge';
import { colors, fonts } from '@/lib/theme';
import { useSession } from '@/stores/session';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.background,
    text: colors.textPrimary,
    notification: colors.accent,
    border: colors.border,
  },
};

export default function RootLayout() {
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const bootstrap = useSession((s) => s.bootstrap);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  // Sem as fontes (erro raro de carregamento) o app segue com a fonte do sistema.
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // A splash nativa fica até a sessão e as fontes estarem prontas. Aí a abertura
  // animada (idêntica no primeiro quadro) assume, esconde a nativa e esmaece.
  const [splashDone, setSplashDone] = useState(false);

  if (status === 'loading' || !fontsReady) return null;

  const signedIn = status === 'signedIn';
  // Sem o aceite da versão atual dos Termos (LGPD), nada além da tela de aceite
  const termsPending = signedIn && !!user?.terms_pending;
  const ready = signedIn && !termsPending && !!user?.profile_completed;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        {ready ? <PushBridge /> : null}
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: { fontFamily: fonts.display, fontSize: 18 },
            headerShadowVisible: false,
            headerBackTitle: 'Voltar',
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={termsPending}>
            <Stack.Screen name="accept-terms" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !termsPending && !user?.profile_completed}>
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={ready}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="occurrence/[id]" options={{ title: 'Treino' }} />
            <Stack.Screen name="gym/[id]" options={{ title: 'Academia' }} />
            <Stack.Screen
              name="filters"
              options={{ presentation: 'modal', title: 'Filtros' }}
            />
            <Stack.Screen name="event/new" options={{ presentation: 'modal', title: 'Criar treino' }} />
            <Stack.Screen name="event/[id]" options={{ presentation: 'modal', title: 'Editar treino' }} />
            <Stack.Screen name="manage/[id]" options={{ title: 'Gerenciar treino' }} />
            <Stack.Screen name="checkin/[id]" options={{ presentation: 'modal', title: 'Check-in' }} />
            <Stack.Screen name="scan/[id]" options={{ presentation: 'modal', title: 'Fazer check-in' }} />
            <Stack.Screen name="notifications" options={{ title: 'Avisos' }} />
            <Stack.Screen name="settings/index" options={{ title: 'Configurações' }} />
            <Stack.Screen name="settings/profile" options={{ title: 'Editar perfil' }} />
            <Stack.Screen name="settings/gym" options={{ title: 'Editar academia' }} />
            <Stack.Screen name="settings/home-gym" options={{ title: 'Academia que frequenta' }} />
            <Stack.Screen name="settings/areas" options={{ title: 'Áreas de alerta' }} />
            <Stack.Screen name="settings/area/[id]" options={{ presentation: 'modal', title: 'Área de alerta' }} />
            <Stack.Screen name="settings/blocked" options={{ title: 'Bloqueados' }} />
            <Stack.Screen name="settings/delete-account" options={{ title: 'Excluir conta' }} />
            <Stack.Screen
              name="attend/[id]"
              options={{ presentation: 'modal', title: 'Confirmar presença' }}
            />
          </Stack.Protected>
        </Stack>
        {splashDone ? null : (
          <AnimatedSplash onReady={() => SplashScreen.hideAsync()} onFinish={() => setSplashDone(true)} />
        )}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
