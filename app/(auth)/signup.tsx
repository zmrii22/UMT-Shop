import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { applyForAdmin, getCurrentUser } from '@/services/auth-service';

export default function SignupScreen() {
  const router = useRouter();
  const { signup, isLoading, user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [facultyDepartment, setFacultyDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [adminReason, setAdminReason] = useState('');
  const [applyAdmin, setApplyAdmin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSignup = async () => {
    if (!name.trim() || !email.trim() || !phoneNumber.trim() || !facultyDepartment.trim() || !password.trim()) {
      Alert.alert('Missing information', 'Please fill in all fields before creating your account.');
      return;
    }

    if (password.trim().length < 8) {
      Alert.alert('Weak password', 'Password must be at least 8 characters.');
      return;
    }

    if (applyAdmin && !adminReason.trim()) {
      Alert.alert('Admin request reason required', 'Please explain why you need admin access.');
      return;
    }

    try {
      await signup({
        name: name.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim(),
        facultyDepartment: facultyDepartment.trim(),
        password,
      });

      if (applyAdmin) {
        const nextUserId = user?.user_id ?? (await getCurrentUser())?.user_id;
        if (nextUserId) {
          await applyForAdmin(nextUserId, adminReason.trim() || 'Requesting admin access.');
        }
        Alert.alert('Account created', 'Your admin request will wait for predefined admin approval.');
      }

      router.replace('/onboarding' as never);
    } catch (error) {
      Alert.alert('Signup failed', error instanceof Error ? error.message : 'Please try again.');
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
          <Text style={styles.description}>Create your student marketplace account.</Text>
        </View>

        <View style={styles.formCard}>
          <View style={styles.formTitleRow}>
            <Ionicons name="sparkles-outline" size={22} color={colors.coral} />
            <Text style={styles.formTitle}>New account</Text>
          </View>
          <TextField label="Full name" placeholder="Zamri Hamzah" value={name} onChangeText={setName} />
          <TextField
            autoCapitalize="none"
            keyboardType="email-address"
            label="Campus email"
            placeholder="yourname@ocean.umt.edu.my"
            value={email}
            onChangeText={setEmail}
          />
          <TextField keyboardType="phone-pad" label="Phone number" placeholder="0123456789" value={phoneNumber} onChangeText={setPhoneNumber} />
          <TextField label="Faculty / department" placeholder="FSKM" value={facultyDepartment} onChangeText={setFacultyDepartment} />
          <View style={styles.passwordField}>
            <Text style={styles.passwordLabel}>Password</Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Minimum 8 characters"
                placeholderTextColor={colors.slate400}
                secureTextEntry={!showPassword}
                style={styles.passwordInput}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword((value) => !value)}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.slate500} />
              </Pressable>
            </View>
          </View>

          <Pressable style={[styles.adminApply, applyAdmin && styles.adminApplyActive]} onPress={() => setApplyAdmin((value) => !value)}>
            <Ionicons name={applyAdmin ? 'checkbox-outline' : 'square-outline'} size={18} color={applyAdmin ? colors.white : colors.brand700} />
            <Text style={[styles.adminApplyText, applyAdmin && styles.adminApplyTextActive]}>Apply for admin access</Text>
            <Pressable
              style={styles.infoButton}
              onPress={() =>
                Alert.alert(
                  'Admin access request',
                  'Use this only if you need to help manage reports, users, orders, disputes, refunds, and marketplace moderation. The predefined admin must approve it before your role changes.'
                )
              }
            >
              <Ionicons name="information-circle-outline" size={18} color={applyAdmin ? colors.white : colors.brand700} />
            </Pressable>
          </Pressable>

          {applyAdmin ? (
            <TextInput
              value={adminReason}
              onChangeText={setAdminReason}
              placeholder="Why do you need admin access?"
              style={styles.reasonInput}
              multiline
            />
          ) : null}

          <PrimaryButton disabled={isLoading} loading={isLoading} title="Create account" onPress={handleSignup} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already registered?</Text>
          <Link href="/(auth)/login" asChild>
            <Pressable>
              <Text style={styles.footerLink}>Sign in</Text>
            </Pressable>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f7fb' },
  container: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 44, paddingBottom: 28 },
  brandBlock: { alignItems: 'center', gap: 8, marginBottom: 18 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoFrame: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.white,
    padding: 7,
    overflow: 'hidden',
    ...shadows.card,
  },
  logo: { width: '100%', height: '100%', borderRadius: 30 },
  appName: { fontSize: 30, fontWeight: '900', color: colors.ink },
  description: { textAlign: 'center', fontSize: 15, color: colors.slate600 },
  formCard: { gap: 13, borderRadius: 18, backgroundColor: colors.white, padding: 20, ...shadows.card },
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
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    color: colors.ink,
  },
  eyeButton: { paddingHorizontal: 14, paddingVertical: 14 },
  adminApply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    backgroundColor: colors.brand50,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  adminApplyActive: { backgroundColor: colors.brand600 },
  adminApplyText: { fontSize: 13, fontWeight: '800', color: colors.brand700 },
  adminApplyTextActive: { color: colors.white },
  infoButton: { marginLeft: 'auto' },
  reasonInput: {
    minHeight: 82,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    padding: 12,
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  footer: { marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  footerText: { fontSize: 14, color: colors.slate600 },
  footerLink: { fontSize: 14, fontWeight: '800', color: colors.brand700 },
});
