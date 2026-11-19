import { ThemeProvider, DefaultTheme } from 'expo-router/react-navigation';
import { router, Stack } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import 'react-native-reanimated';

import { AuthProvider, useAuthContext } from '@/context/auth-context';
import { colors } from '@/lib/theme';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider value={DefaultTheme}>
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppNavigator() {
  const { isLoading } = useAuthContext();

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      const targetRoute = String(data.targetRoute ?? '');
      const threadId = String(data.threadId ?? '');
      const productId = String(data.productId ?? '');
      const orderId = String(data.orderId ?? '');
      const disputeId = String(data.disputeId ?? '');
      const supportId = String(data.supportId ?? '');
      const targetType = String(data.targetType ?? '');

      if (targetRoute) {
        router.push(targetRoute as never);
        return;
      }
      if (threadId || targetType === 'chat') {
        router.push({ pathname: '/chat/[id]' as never, params: { id: threadId || String(data.targetId ?? '') } as never });
        return;
      }
      if (productId || targetType === 'product') {
        router.push({ pathname: '/product/[id]' as never, params: { id: productId || String(data.targetId ?? '') } as never });
        return;
      }
      if (orderId || targetType === 'order') {
        router.push({ pathname: '/account/orders' as never, params: orderId ? { orderId } : undefined });
        return;
      }
      if (disputeId || targetType === 'dispute') {
        router.push('/account/disputes-history' as never);
        return;
      }
      if (supportId || targetType === 'support') {
        router.push('/account/support-history' as never);
        return;
      }
      if (targetType === 'wallet') {
        router.push('/account/wallet' as never);
      }
    });

    return () => subscription.remove();
  }, []);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={colors.brand500} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTransparent: false,
        animation: 'slide_from_right',
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(admin)" options={{ headerShown: false }} />
      <Stack.Screen name="checkout" options={{ title: 'Checkout' }} />
      <Stack.Screen name="messages" options={{ title: 'Messages' }} />
      <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
      <Stack.Screen name="search" options={{ title: 'Search' }} />
      <Stack.Screen name="reset-password" options={{ title: 'Reset Password' }} />
      <Stack.Screen name="product/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      <Stack.Screen name="account/orders" options={{ title: 'My Orders' }} />
      <Stack.Screen name="account/receipt/[id]" options={{ title: 'Receipt' }} />
      <Stack.Screen name="account/shipping-address" options={{ title: 'Shipping Address' }} />
      <Stack.Screen name="account/reviews" options={{ title: 'My Reviews' }} />
      <Stack.Screen name="account/settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="account/listings" options={{ title: 'My Listings' }} />
      <Stack.Screen name="account/edit-profile" options={{ title: 'Edit Profile' }} />
      <Stack.Screen name="account/support" options={{ title: 'Customer Support' }} />
      <Stack.Screen name="account/support-history" options={{ title: 'Support History' }} />
      <Stack.Screen name="account/disputes" options={{ title: 'Refund & Disputes' }} />
      <Stack.Screen name="account/disputes-history" options={{ title: 'Dispute History' }} />
      <Stack.Screen name="account/report-history" options={{ title: 'Report History' }} />
      <Stack.Screen name="account/withdrawal" options={{ title: 'Withdrawal' }} />
      <Stack.Screen name="account/wallet" options={{ title: 'Wallet' }} />
      <Stack.Screen name="seller/new-product" options={{ title: 'Add Product', presentation: 'modal' }} />
      <Stack.Screen name="seller/orders" options={{ title: 'Seller Orders' }} />
      <Stack.Screen name="seller/orders-history" options={{ title: 'Seller History' }} />
      <Stack.Screen name="seller/edit-product/[id]" options={{ title: 'Edit Product' }} />
      <Stack.Screen name="seller-profile/[id]" options={{ title: 'Seller Profile' }} />
      <Stack.Screen name="payment-success" options={{ title: 'Payment Status' }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sand,
  },
});
