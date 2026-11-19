import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';

import { useCart } from '@/hooks/use-cart';
import { colors, shadows } from '@/lib/theme';
import { handlePaymentReturn } from '@/services/orders-service';

export default function PaymentSuccessScreen() {
  const params = useLocalSearchParams<{ status_id?: string; order_id?: string; billcode?: string }>();
  const [message, setMessage] = useState('Checking payment status...');
  const [success, setSuccess] = useState(false);
  const scale = useSharedValue(0.8);
  const soundRef = useRef<{ release: () => void } | null>(null);
  const { clearCart } = useCart();

  useEffect(() => {
    let disposed = false;
    const run = async () => {
      const result = await handlePaymentReturn({
        orderId: params.order_id ?? '',
        statusId: params.status_id,
        billCode: params.billcode,
      });

      if (disposed) return;

      setSuccess(result.success);
      setMessage(result.message);
      scale.value = withSequence(withSpring(1.08), withSpring(1));
      Vibration.vibrate(120);

      if (result.success) {
        clearCart();
        if (Platform.OS !== 'web') {
          try {
            const { createAudioPlayer } = await import('expo-audio');
            if (disposed) return;
            const sound = createAudioPlayer({
              uri: 'https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg',
            });
            soundRef.current = sound;
            sound.play();
          } catch {
            // Keep the success flow working even if the remote sound is blocked.
          }
        }
      }
    };

    void run();

    return () => {
      disposed = true;
      soundRef.current?.release();
      soundRef.current = null;
    };
  }, [clearCart, params.billcode, params.order_id, params.status_id, scale]);

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Payment Status' }} />
      <Animated.View style={[styles.card, badgeStyle]}>
        <View style={[styles.iconWrap, success ? styles.iconSuccess : styles.iconPending]}>
          <Text style={styles.iconText}>{success ? 'OK' : '!'}</Text>
        </View>
        <Text style={styles.title}>{success ? 'Payment Complete' : 'Payment Unsuccessful'}</Text>
        <Text style={styles.description}>{message}</Text>
        <Pressable style={styles.button} onPress={() => router.push('/account/orders')}>
          <Text style={styles.buttonText}>View My Orders</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.sand,
  },
  card: {
    width: '100%',
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 28,
    alignItems: 'center',
    gap: 14,
    ...shadows.card,
  },
  iconWrap: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSuccess: { backgroundColor: colors.brand600 },
  iconPending: { backgroundColor: colors.coral },
  iconText: { fontSize: 32, fontWeight: '800', color: colors.white },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  description: { textAlign: 'center', fontSize: 15, lineHeight: 22, color: colors.slate600 },
  button: {
    marginTop: 8,
    width: '100%',
    borderRadius: 18,
    backgroundColor: colors.brand600,
    paddingVertical: 16,
  },
  buttonText: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.white },
});
