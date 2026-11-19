import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { colors, shadows } from '@/lib/theme';
import { resetPasswordWithCode } from '@/services/auth-service';

function extractOobCode(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return '';

  try {
    const url = new URL(trimmed);
    return url.searchParams.get('oobCode') ?? url.searchParams.get('code') ?? trimmed;
  } catch {
    const match = trimmed.match(/[?&]oobCode=([^&]+)/);
    return match?.[1] ? decodeURIComponent(match[1]) : trimmed;
  }
}

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string; oobCode?: string; code?: string }>();
  const initialCode = useMemo(() => String(params.oobCode ?? params.code ?? ''), [params.code, params.oobCode]);
  const [email] = useState(String(params.email ?? ''));
  const [resetCode, setResetCode] = useState(initialCode);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleResetPassword = async () => {
    const code = extractOobCode(resetCode);
    if (!code) {
      Alert.alert('Reset link required', 'Paste the reset link or code from your email.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak password', 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password mismatch', 'Both password fields must match.');
      return;
    }

    try {
      setIsSubmitting(true);
      await resetPasswordWithCode(code, password);
      Alert.alert('Password updated', 'Your Firebase Auth password and app login password are now synced.', [
        {
          text: 'Back to login',
          onPress: () => router.replace('/(auth)/login'),
        },
      ]);
    } catch (error) {
      Alert.alert('Reset failed', error instanceof Error ? error.message : 'Please request a new reset email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <Stack.Screen options={{ title: 'Reset Password' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.brandBlock}>
          <View style={styles.logoFrame}>
            <Image source={require('../assets/logo.png')} style={styles.logo} contentFit="cover" />
          </View>
          <Text style={styles.title}>Create new password</Text>
          {email ? <Text style={styles.description}>{email}</Text> : null}
        </View>

        <View style={styles.formCard}>
          <TextField
            label="Reset link or code"
            placeholder="Paste the full email link or oobCode"
            value={resetCode}
            onChangeText={setResetCode}
            autoCapitalize="none"
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>New password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Enter new password"
                placeholderTextColor={colors.slate400}
                style={styles.passwordInput}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword((value) => !value)}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.slate500} />
              </Pressable>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Confirm password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor={colors.slate400}
                style={styles.passwordInput}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowConfirmPassword((value) => !value)}>
                <Ionicons name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.slate500} />
              </Pressable>
            </View>
          </View>

          <PrimaryButton
            disabled={isSubmitting}
            loading={isSubmitting}
            title="Update password"
            onPress={handleResetPassword}
          />
        </View>

        <Pressable style={styles.backButton} onPress={() => router.replace('/(auth)/login')}>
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
  title: { textAlign: 'center', fontSize: 28, fontWeight: '900', color: colors.ink },
  description: { textAlign: 'center', fontSize: 14, lineHeight: 21, color: colors.slate600 },
  formCard: { gap: 14, borderRadius: 18, backgroundColor: colors.white, padding: 20, ...shadows.card },
  fieldGroup: { gap: 8 },
  label: { fontSize: 14, fontWeight: '500', color: colors.ink },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: '#f8fafc',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    color: colors.ink,
  },
  eyeButton: {
    height: 48,
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: { marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '800', color: colors.brand700 },
});
