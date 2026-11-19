import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useState } from 'react';

import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { getCurrentUser } from '@/services/auth-service';

export default function LoginScreen() {
  const router = useRouter();
  const { login, isLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    try {
      await login(email.trim(), password);
      const nextUser = await getCurrentUser();
      router.replace(nextUser?.role === 'admin' ? '/(admin)/dashboard' : '/(tabs)/home');
    } catch (error) {
      Alert.alert('Login failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.brandBlock}>
          <View style={styles.logoRow}>
            <View style={styles.logoFrame}>
              <Image source={require('../../assets/logo.png')} style={styles.logo} contentFit="cover" />
            </View>
            <Text style={styles.appName}>UMT Shop</Text>
          </View>
          <Text style={styles.description}>Campus marketplace for verified UMT students.</Text>
        </View>

        <View style={styles.formCard}>
          <View style={styles.formTitleRow}>
            <Ionicons name="person-circle-outline" size={24} color={colors.brand700} />
            <Text style={styles.formTitle}>Welcome back</Text>
          </View>
          <TextField
            autoCapitalize="none"
            keyboardType="email-address"
            label="Email"
            placeholder="yourname@ocean.umt.edu.my"
            value={email}
            onChangeText={setEmail}
          />
          <View style={styles.passwordField}>
            <Text style={styles.passwordLabel}>Password</Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                placeholder="Enter your password"
                placeholderTextColor={colors.slate400}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                style={styles.passwordInput}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword((current) => !current)}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.slate600} />
              </Pressable>
            </View>
          </View>
          <Pressable
            style={styles.resetButton}
            onPress={() =>
              router.push({
                pathname: '/(auth)/forgot-password' as never,
                params: { email: email.trim() } as never,
              })
            }
          >
            <Text style={styles.resetText}>Forgot password?</Text>
          </Pressable>
          <PrimaryButton disabled={isLoading} loading={isLoading} title="Sign in" onPress={handleLogin} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Need an account?</Text>
          <Link href="/(auth)/signup" asChild>
            <Pressable>
              <Text style={styles.footerLink}>Create one</Text>
            </Pressable>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f7fb' },
  container: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 34 },
  brandBlock: { alignItems: 'center', gap: 8, marginBottom: 22 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
  appName: { fontSize: 32, fontWeight: '900', color: colors.ink },
  description: { textAlign: 'center', fontSize: 15, lineHeight: 22, color: colors.slate600 },
  formCard: { gap: 14, borderRadius: 18, backgroundColor: colors.white, padding: 20, ...shadows.card },
  formTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  passwordField: { gap: 8 },
  passwordLabel: { fontSize: 14, fontWeight: '500', color: colors.ink },
  passwordInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: '#f8fafc',
    paddingRight: 12,
  },
  passwordInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 16, fontSize: 16, color: colors.ink },
  eyeButton: { padding: 8 },
  resetButton: { alignSelf: 'flex-end', paddingVertical: 2 },
  resetText: { fontSize: 13, fontWeight: '800', color: colors.brand700 },
  footer: { marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  footerText: { fontSize: 14, color: colors.slate600 },
  footerLink: { fontSize: 14, fontWeight: '800', color: colors.brand700 },
});
