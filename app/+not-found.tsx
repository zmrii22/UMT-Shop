import { Link, Stack } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Missing page' }} />
      <View style={styles.container}>
        <Text style={styles.title}>That page is missing.</Text>
        <Text style={styles.description}>
          The route may have moved while UMTShop is still being built.
        </Text>
        <Link href="/(tabs)/home" asChild>
          <Pressable style={styles.button}>
            <Text style={styles.buttonText}>Back to home</Text>
          </Pressable>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sand,
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 30,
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
  button: {
    marginTop: 24,
    borderRadius: 999,
    backgroundColor: colors.brand600,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
});
