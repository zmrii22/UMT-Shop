import { ScrollView, Text, View } from 'react-native';

import { inboxPreview } from '@/lib/seed-data';

export default function InboxScreen() {
  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, gap: 20 }}
    >
      <View className="rounded-[28px] bg-white p-5 shadow-soft">
        <Text className="text-2xl font-bold text-slate-900">In-app messaging</Text>
        <Text className="mt-2 text-sm leading-6 text-slate-600">
          Buyers and sellers can negotiate safely here instead of jumping out to WhatsApp or Telegram.
        </Text>
      </View>

      {inboxPreview.map((chat) => (
        <View key={chat.id} className="rounded-[28px] bg-white p-5 shadow-soft">
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text className="text-lg font-semibold text-slate-900">{chat.name}</Text>
              <Text className="mt-2 text-sm leading-6 text-slate-600">{chat.lastMessage}</Text>
            </View>
            <Text className="text-xs font-semibold uppercase tracking-[1px] text-slate-400">{chat.updatedAt}</Text>
          </View>

          {chat.unread > 0 ? (
            <View className="mt-4 self-start rounded-full bg-brand-100 px-3 py-1">
              <Text className="text-xs font-semibold text-brand-700">{chat.unread} unread</Text>
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}
