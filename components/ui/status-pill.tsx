import { Text, View } from 'react-native';

type Props = {
  label: string;
  tone?: 'green' | 'amber' | 'slate';
};

const toneMap = {
  green: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  slate: 'bg-slate-100 text-slate-700',
};

export function StatusPill({ label, tone = 'slate' }: Props) {
  return (
    <View className={`self-start rounded-full px-3 py-1 ${toneMap[tone]}`}>
      <Text className="text-xs font-semibold">{label}</Text>
    </View>
  );
}
