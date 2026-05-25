import { ScrollView, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { SectionHeading } from '@/components/ui/section-heading';
import { useAuth } from '@/providers/auth-provider';

export default function SellScreen() {
  const { user } = useAuth();

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, gap: 20 }}
    >
      <View className="rounded-[28px] bg-white p-5 shadow-soft">
        <SectionHeading
          eyebrow="Seller flow"
          title="List a product in three steps"
          description="This screen is structured for camera upload, Appwrite storage, and product submission."
        />

        <View className="mt-5 gap-3">
          {[
            'Capture or upload up to five images.',
            'Add title, price, category, condition, and pickup location.',
            'Submit to Appwrite so it appears in the live marketplace feed.',
          ].map((step, index) => (
            <View key={step} className="flex-row gap-3 rounded-[22px] bg-slate-50 p-4">
              <View className="h-8 w-8 items-center justify-center rounded-full bg-brand-700">
                <Text className="font-bold text-white">{index + 1}</Text>
              </View>
              <Text className="flex-1 text-sm leading-6 text-slate-700">{step}</Text>
            </View>
          ))}
        </View>
      </View>

      {user ? (
        <View className="rounded-[28px] bg-white p-5 shadow-soft">
          <Text className="text-lg font-semibold text-slate-900">Logged in as {user.email}</Text>
          <Text className="mt-2 text-sm leading-6 text-slate-600">
            Add a dedicated create-listing form next. The auth provider is already in place, so you can require verified
            UMT accounts before submission.
          </Text>
        </View>
      ) : (
        <EmptyState
          title="Login required to sell"
          description="Public users can browse products, but selling should stay behind authenticated UMT student accounts."
        />
      )}
    </ScrollView>
  );
}
