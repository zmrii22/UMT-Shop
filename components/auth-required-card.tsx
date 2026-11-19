import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, shadows } from '@/lib/theme';

type Props = {
  title: string;
  description: string;
};

export function AuthRequiredCard({ title, description }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>

      <View style={styles.actions}>
        <Link href="/(auth)/login" asChild>
          <Pressable style={styles.primaryButton}>
            <Text style={styles.primaryLabel}>Login</Text>
          </Pressable>
        </Link>
        <Link href="/(auth)/signup" asChild>
          <Pressable style={styles.secondaryButton}>
            <Text style={styles.secondaryLabel}>Sign up</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 24,
    ...shadows.card,
  },
  title: {
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  description: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 24,
    color: colors.slate600,
  },
  actions: {
    marginTop: 20,
    gap: 12,
  },
  primaryButton: {
    borderRadius: 999,
    backgroundColor: colors.brand600,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  primaryLabel: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
  secondaryButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.brand200,
    backgroundColor: colors.brand50,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  secondaryLabel: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: colors.brand700,
  },
});
