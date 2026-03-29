import React, { useRef, useState, useEffect } from 'react';
import { StyleSheet, SafeAreaView, Platform, StatusBar, BackHandler, ActivityIndicator, View, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import NetInfo from '@react-native-community/netinfo';

// Notification handler configuration
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

// Push notification registration logic
async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'web') return;

  let token;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#10b981', // Brand green
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for push notification!');
      return;
    }

    try {
      const projectId = Constants?.expoConfig?.extra?.eas?.projectId || Constants?.easConfig?.projectId;
      token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch (_e) {
      token = (await Notifications.getExpoPushTokenAsync()).data;
    }
  } else {
    console.log('Must use physical device for Push Notifications');
  }

  return token;
}

export default function App() {
  // Runtime URL selection priority:
  // 1) EXPO_PUBLIC_WEB_URL_OVERRIDE (always wins)
  // 2) __DEV__ ? EXPO_PUBLIC_WEB_URL_DEV : EXPO_PUBLIC_WEB_URL_PROD
  // 3) fallback to hostUri/localhost for dev and production domain for prod
  const envOverrideUrl = process.env.EXPO_PUBLIC_WEB_URL_OVERRIDE?.trim();
  const envDevUrl = process.env.EXPO_PUBLIC_WEB_URL_DEV?.trim();
  const envProdUrl = process.env.EXPO_PUBLIC_WEB_URL_PROD?.trim();

  const prodUrl = envProdUrl || 'https://crm.maxpinetechnology.com';
  const hostUri = Constants?.expoConfig?.hostUri;
  const fallbackDevUrl = hostUri ? `http://${hostUri.split(':')[0]}:5173` : 'http://localhost:5173';
  const devUrl = envDevUrl || fallbackDevUrl;
  const url = envOverrideUrl || (__DEV__ ? devUrl : prodUrl);
  const isWeb = Platform.OS === 'web';

  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;

    // Expo web should open the target CRM URL directly instead of nesting WebView.
    if (!window.location.href.startsWith(url)) {
      window.location.replace(url);
    }
  }, [isWeb, url]);

  const webViewRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [expoPushToken, setExpoPushToken] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean | null>(true);

  // Monitor loading timeout
  useEffect(() => {
    if (!isLoading) return;

    const timeoutId = setTimeout(() => {
      setIsLoading(false);
    }, 30000); // 30 sec timeout for slow networks

    return () => clearTimeout(timeoutId);
  }, [isLoading]);

  // Network Connectivity
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });
    return () => unsubscribe();
  }, []);

  // Push Ticket Registration
  useEffect(() => {
    if (isWeb) return;

    registerForPushNotificationsAsync().then(token => {
      if (token) setExpoPushToken(token);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data?.url && webViewRef.current) {
        // If a URL is attached to push, we can navigate directly
        // webViewRef.current.injectJavaScript(`window.location.href = "${data.url}";`);
      }
    });

    return () => subscription.remove();
  }, [isWeb]);

  // WebView JavaScript Injection
  // We inject a class so the web app can hide navbars/footers if needed
  const injectedJavaScript = `
    document.body.classList.add('is-mobile-app');
    
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
    }

    ${expoPushToken ? `
    window.addEventListener('load', function() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'PUSH_TOKEN',
          token: '${expoPushToken}'
        }));
      }
    });
    ` : ''}
    true;
  `;

  // Android Hardware Back Button
  useEffect(() => {
    if (Platform.OS === 'android') {
      const onBackPress = () => {
        if (canGoBack && webViewRef.current) {
          webViewRef.current.goBack();
          return true;
        }
        return false;
      };

      BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => BackHandler.removeEventListener('hardwareBackPress', onBackPress);
    }
  }, [canGoBack]);

  const handleRetry = () => {
    setHasError(false);
    setIsLoading(true);
    webViewRef.current?.reload();
  };

  // Modern Loading Screen
  const renderLoading = () => (
    <View style={styles.loadingContainer}>
      <View style={styles.loadingContent}>
        <View style={styles.logoCircle}>
          {/* Logo placeholder - replace with actual icon.png later */}
          <Text style={styles.logoAbbr}>MP</Text>
        </View>
        <Text style={styles.loadingTitle}>Maxpine CRM</Text>
        <ActivityIndicator size="large" color="#057642" />
        <Text style={styles.loadingText}>Loading Workspace...</Text>
      </View>
    </View>
  );

  // Error / Offline Screen
  if (isConnected === false || hasError) {
    return (
      <SafeAreaView style={styles.container}>
        <ExpoStatusBar style="auto" />
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>{isConnected === false ? '📡' : '⚠️'}</Text>
          <Text style={styles.errorTitle}>
            {isConnected === false ? 'No Connection' : 'Load Failure'}
          </Text>
          <Text style={styles.errorMessage}>
            {isConnected === false
              ? 'Please check your internet and try again.'
              : 'Unable to reach Maxpine CRM. Please retry later.'}
          </Text>
          <Text style={styles.retryButton} onPress={handleRetry}>
            Tap to Refresh
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ExpoStatusBar style="auto" />
      {isLoading && renderLoading()}
      <WebView
        ref={isWeb ? undefined : webViewRef}
        source={{ uri: url }}
        style={styles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={false}
        scalesPageToFit={true}
        allowsBackForwardNavigationGestures={true}
        pullToRefreshEnabled={true}
        injectedJavaScript={injectedJavaScript}
        onNavigationStateChange={(navState) => {
          setCanGoBack(navState.canGoBack);
        }}
        onLoadStart={() => setIsLoading(true)}
        onLoadEnd={() => setIsLoading(false)}
        onLoadProgress={({ nativeEvent }) => {
          if (nativeEvent.progress >= 0.9) {
            setIsLoading(false);
          }
        }}
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        onHttpError={(event) => {
          if (event.nativeEvent.statusCode >= 400) {
            // Only stop if critical error
          }
        }}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        cacheEnabled={true}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0
  },
  webview: {
    flex: 1,
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  loadingContent: {
    alignItems: 'center',
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#057642', // New greenish primary color
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    elevation: 8,
    shadowColor: '#057642',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  logoAbbr: {
    color: '#fff',
    fontSize: 32,
    fontWeight: 'bold',
  },
  loadingTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 24,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorIcon: {
    fontSize: 64,
    marginBottom: 20,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  errorMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
  retryButton: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    backgroundColor: '#057642', // New greenish primary color
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 4,
  },
});
