import { ScrollView, Text, View, Pressable } from 'react-native';

import { hasAppwriteConfig } from '@/lib/appwrite';
import { useAuth } from '@/providers/auth-provider';

export default function ProfileScreen() {
  const { user, logout } = useAuth();

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, gap: 20 }}
    >
      <View className="rounded-[28px] bg-brand-900 p-6 shadow-soft">
        <Text className="text-sm font-semibold uppercase tracking-[2px] text-emerald-200">Identity</Text>
        <Text className="mt-3 text-3xl font-bold text-white">{user ? user.name : 'Guest visitor'}</Text>
        <Text className="mt-2 text-base text-emerald-50">
          {user ? user.email : 'Browse publicly first, then sign in with your @umt.edu.my account.'}
        </Text>
      </View>

      <View className="rounded-[28px] bg-white p-5 shadow-soft">
        <Text className="text-lg font-semibold text-slate-900">Implementation status</Text>
        <Text className="mt-3 text-sm leading-6 text-slate-600">
          AuthProvider is wired for Appwrite sessions and falls back to demo mode when environment variables are missing.
        </Text>
        <Text className="mt-2 text-sm leading-6 text-slate-600">
          Appwrite configured: <Text className="font-semibold text-slate-900">{hasAppwriteConfig ? 'Yes' : 'No'}</Text>
        </Text>
      </View>

      {user ? (
        <Pressable onPress={() => void logout()} className="rounded-[24px] bg-slate-900 px-5 py-4">
          <Text className="text-center text-base font-semibold text-white">Logout</Text>
        </Pressable>
      ) : (
        <View className="rounded-[28px] bg-white p-5 shadow-soft">
          <Text className="text-lg font-semibold text-slate-900">Next step</Text>
          <Text className="mt-2 text-sm leading-6 text-slate-600">
            Add a login and sign-up route, then call `account.create()` and `account.createEmailPasswordSession()` for
            verified student onboarding.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
