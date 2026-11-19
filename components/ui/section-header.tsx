import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

type SectionHeaderProps = {
  eyebrow: string;
  title: string;
};

export function SectionHeader({ eyebrow, title }: SectionHeaderProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  eyebrow: {
    fontSize: 14,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 3,
    color: colors.brand600,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
  },
});
