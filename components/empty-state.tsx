import { Text, View } from 'react-native';

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <View className="rounded-[28px] bg-white p-6 shadow-soft">
      <Text className="text-lg font-semibold text-slate-900">{title}</Text>
      <Text className="mt-2 text-sm leading-6 text-slate-600">{description}</Text>
    </View>
  );
}
