import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/lib/theme';

type PrimaryButtonProps = {
  disabled?: boolean;
  loading?: boolean;
  title: string;
  onPress: () => void;
};

export function PrimaryButton({ disabled, loading, title, onPress }: PrimaryButtonProps) {
  return (
    <Pressable
      style={[styles.button, { backgroundColor: disabled ? colors.brand300 : colors.brand600 }]}
      disabled={disabled}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <Text style={styles.title}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 8,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
});
