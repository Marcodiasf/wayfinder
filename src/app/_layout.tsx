// Define a tarefa de GPS em segundo plano logo no arranque (tem de existir antes de o sistema a chamar).
import '@/tracking/backgroundTask';

import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, useFonts } from '@expo-google-fonts/space-grotesk';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { migrate } from '@/db/migrations';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  // Sem as letras (ou se falharem), o ecrã de arranque continua visível por uns instantes.
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SQLiteProvider databaseName="wayfinder.db" onInit={migrate}>
          <SettingsProvider>
            <AppStack />
          </SettingsProvider>
        </SQLiteProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppStack() {
  const { colors, dark, fonts } = useTheme();
  const { t } = useTranslation();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontFamily: fonts.display },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="trips/new" options={{ title: t('trips.new'), presentation: 'modal' }} />
        {/* A viagem abre diretamente no mapa, com a sua própria barra de topo. */}
        <Stack.Screen name="trips/[tripId]/index" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="trips/[tripId]/agent" options={{ title: t('agent.title'), presentation: 'modal' }} />
        <Stack.Screen name="trips/[tripId]/edit" options={{ title: t('trips.edit'), presentation: 'modal' }} />
        <Stack.Screen name="trips/[tripId]/pois/new" options={{ title: t('pois.new'), presentation: 'modal' }} />
        <Stack.Screen name="trips/[tripId]/pois/[poiId]" options={{ title: t('pois.edit'), presentation: 'modal' }} />
        <Stack.Screen name="trips/[tripId]/lodgings/new" options={{ title: t('lodgings.new'), presentation: 'modal' }} />
        <Stack.Screen
          name="trips/[tripId]/lodgings/[lodgingId]"
          options={{ title: t('lodgings.edit'), presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}
