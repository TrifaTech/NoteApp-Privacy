import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { NotesProvider } from '@/contexts/NotesContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';

// Keep splash visible until app is ready to prevent white screen / crash on launch
SplashScreen.preventAutoHideAsync();

// AdMob: UMP consent + Mobile Ads init run from useGoogleMobileAdsReady (used by BannerAd.native),
// deferred after interactions — not in the root layout — to reduce launch risk.

export const unstable_settings = {
  anchor: '(tabs)',
};

function AppContent() {
  const { isDark } = useTheme();

  useEffect(() => {
    // Hide splash once root UI is mounted (reduces launch crash risk)
    SplashScreen.hideAsync();
  }, []);

  return (
    <NavigationThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen 
          name="note-editor" 
          options={{ 
            presentation: 'card',
            headerShown: false,
            animation: 'slide_from_right',
          }} 
        />
      </Stack>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NotesProvider>
          <AppContent />
        </NotesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
