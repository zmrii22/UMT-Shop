import { Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { ScrollView, Text, View } from 'react-native';

import { StatusPill } from '@/components/ui/status-pill';
import { featuredProducts } from '@/lib/seed-data';

export default function ProductDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = featuredProducts.find((item) => item.id === id);

  if (!product) {
    return (
      <ScrollView
        className="flex-1 bg-mist"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 20 }}
      >
        <Text className="text-lg font-semibold text-slate-900">Product not found</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 24 }}
    >
      <Stack.Screen options={{ title: product.title }} />
      <Image source={{ uri: product.images[0] }} style={{ height: 320, width: '100%' }} contentFit="cover" />

      <View className="gap-5 px-5 pt-5">
        <View className="rounded-[28px] bg-white p-5 shadow-soft">
          <View className="flex-row items-start justify-between gap-4">
            <View className="flex-1 gap-2">
              <Text className="text-2xl font-bold text-slate-900">{product.title}</Text>
              <Text className="text-base text-slate-500">
                {product.category} • {product.condition}
              </Text>
            </View>
            <StatusPill
              label={product.status}
              tone={product.status === 'Available' ? 'green' : product.status === 'Reserved' ? 'amber' : 'slate'}
            />
          </View>

          <Text className="mt-4 text-3xl font-bold text-brand-700">RM {product.price}</Text>
          <Text className="mt-4 text-base leading-7 text-slate-700">{product.description}</Text>
        </View>

        <View className="rounded-[28px] bg-white p-5 shadow-soft">
          <Text className="text-lg font-semibold text-slate-900">Seller information</Text>
          <Text className="mt-3 text-sm leading-6 text-slate-600">{product.sellerName}</Text>
          <Text className="text-sm leading-6 text-slate-600">{product.sellerFaculty}</Text>
          <Text className="text-sm leading-6 text-slate-600">{product.location}</Text>
        </View>

        <View className="rounded-[28px] bg-white p-5 shadow-soft">
          <Text className="text-lg font-semibold text-slate-900">Secure transaction flow</Text>
          <Text className="mt-3 text-sm leading-6 text-slate-600">
            Browse publicly, require login for cart and checkout, collect payment through ToyyibPay, and release escrow
            after buyer confirmation.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
