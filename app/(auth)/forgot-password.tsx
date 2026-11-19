import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { colors, shadows } from '@/lib/theme';
import { requestPasswordReset } from '@/services/auth-service';

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(String(params.email ?? ''));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendReset = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      Alert.alert('Email required', 'Enter your registered email first.');
      return;
    }

    try {
      setIsSubmitting(true);
      await requestPasswordReset(normalizedEmail);
      Alert.alert(
        'Reset email sent',
        'Check your inbox and spam folder. If the link opens in browser, paste the full link/code on the next page. Wait a few minutes before requesting again.',
        [
          {
            text: 'Open reset page',
            onPress: () =>
              router.push({
                pathname: '/reset-password' as never,
                params: { email: normalizedEmail } as never,
              }),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Password reset unavailable', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.brandBlock}>
          <View style={styles.logoFrame}>
            <Image source={require('../../assets/logo.png')} style={styles.logo} contentFit="cover" />
          </View>
          <Text style={styles.title}>Reset password</Text>
          <Text style={styles.description}>We will prepare your Firebase Auth account and send a fresh reset link.</Text>
        </View>

        <View style={styles.formCard}>
          <View style={styles.formTitleRow}>
            <Ionicons name="mail-outline" size={22} color={colors.brand700} />
            <Text style={styles.formTitle}>Forgot password</Text>
          </View>
          <TextField
            autoCapitalize="none"
            keyboardType="email-address"
            label="Email"
            placeholder="yourname@ocean.umt.edu.my"
            value={email}
            onChangeText={setEmail}
          />
          <PrimaryButton
            disabled={isSubmitting}
            loading={isSubmitting}
            title="Send reset email"
            onPress={handleSendReset}
          />
          <Pressable
            style={styles.secondaryButton}
            onPress={() =>
              router.push({
                pathname: '/reset-password' as never,
                params: { email: email.trim() } as never,
              })
            }
          >
            <Text style={styles.secondaryText}>I already have a reset link</Text>
          </Pressable>
        </View>

        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={16} color={colors.brand700} />
          <Text style={styles.backText}>Back to login</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f7fb' },
  container: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 34 },
  brandBlock: { alignItems: 'center', gap: 8, marginBottom: 22 },
  logoFrame: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: colors.white,
    padding: 8,
    overflow: 'hidden',
    ...shadows.card,
  },
  logo: { width: '100%', height: '100%', borderRadius: 34 },
  title: { fontSize: 30, fontWeight: '900', color: colors.ink },
  description: { textAlign: 'center', fontSize: 15, lineHeight: 22, color: colors.slate600 },
  formCard: { gap: 14, borderRadius: 18, backgroundColor: colors.white, padding: 20, ...shadows.card },
  formTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  secondaryButton: { alignItems: 'center', paddingVertical: 4 },
  secondaryText: { fontSize: 13, fontWeight: '800', color: colors.brand700 },
  backButton: { marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '800', color: colors.brand700 },
});
