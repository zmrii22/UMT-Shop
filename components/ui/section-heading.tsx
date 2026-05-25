import { Text, View } from 'react-native';

type Props = {
  eyebrow: string;
  title: string;
  description: string;
};

export function SectionHeading({ eyebrow, title, description }: Props) {
  return (
    <View className="gap-1">
      <Text className="text-xs font-semibold uppercase tracking-[2px] text-brand-600">{eyebrow}</Text>
      <Text className="text-2xl font-bold text-slate-900">{title}</Text>
      <Text className="text-sm leading-6 text-slate-600">{description}</Text>
    </View>
  );
}
