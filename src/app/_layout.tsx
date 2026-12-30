// Define a tarefa de GPS em segundo plano logo no arranque (tem de existir antes de o sistema a chamar).
import '@/tracking/backgroundTask';

import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { migrate } from '@/db/migrations';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName="wayfinder.db" onInit={migrate}>
        <SettingsProvider>
          <AppStack />
        </SettingsProvider>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

function AppStack() {
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="index" options={{ title: t('trips.title'), headerLargeTitle: true }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title'), presentation: 'modal' }} />
        <Stack.Screen name="trips/new" options={{ title: t('trips.new'), presentation: 'modal' }} />
        <Stack.Screen name="trips/[tripId]/index" options={{ title: '' }} />
        <Stack.Screen name="trips/[tripId]/map" options={{ title: t('map.title') }} />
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
