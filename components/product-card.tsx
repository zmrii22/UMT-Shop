import { Link } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { Product } from '@/lib/types';
import { StatusPill } from '@/components/ui/status-pill';

export function ProductCard({ product }: { product: Product }) {
  const tone = product.status === 'Available' ? 'green' : product.status === 'Reserved' ? 'amber' : 'slate';

  return (
    <Link href={`/product/${product.id}`} asChild>
      <Pressable className="mb-4 overflow-hidden rounded-[28px] bg-white shadow-soft">
        <Image source={{ uri: product.images[0] }} style={{ height: 220, width: '100%' }} contentFit="cover" />

        <View className="gap-3 p-4">
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-1">
              <Text className="text-lg font-semibold text-slate-900">{product.title}</Text>
              <Text className="text-sm text-slate-500">
                {product.category} • {product.condition}
              </Text>
            </View>

            <StatusPill label={product.status} tone={tone} />
          </View>

          <Text className="text-2xl font-bold text-brand-700">RM {product.price}</Text>

          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-slate-600">{product.sellerName}</Text>
            <Text className="text-sm text-slate-500">{product.location}</Text>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
