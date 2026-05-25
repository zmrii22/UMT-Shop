import { Link } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, Text, View } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { SectionHeading } from '@/components/ui/section-heading';
import { StatusPill } from '@/components/ui/status-pill';
import { featuredProducts, orders } from '@/lib/seed-data';

export default function HomeScreen() {
  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, gap: 20 }}
    >
      <LinearGradient
        colors={['#0f766e', '#18754c', '#34d399']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 32, padding: 24 }}
      >
        <StatusPill label="Campus-exclusive marketplace" tone="green" />
        <Text className="mt-4 text-3xl font-bold leading-tight text-white">
          Buy and sell safely inside the UMT community.
        </Text>
        <Text className="mt-3 text-base leading-7 text-emerald-50">
          Verified student access, escrow-ready checkout flow, and delivery tracking in one Expo app.
        </Text>

        <View className="mt-6 flex-row gap-3">
          <View className="flex-1 rounded-[24px] bg-white/20 p-4">
            <Text className="text-3xl font-bold text-white">128</Text>
            <Text className="mt-1 text-sm text-emerald-50">Active listings</Text>
          </View>
          <View className="flex-1 rounded-[24px] bg-white/20 p-4">
            <Text className="text-3xl font-bold text-white">96%</Text>
            <Text className="mt-1 text-sm text-emerald-50">Completed safely</Text>
          </View>
        </View>
      </LinearGradient>

      <SectionHeading
        eyebrow="Featured"
        title="Fresh items from around campus"
        description="This starter uses seeded data now and is ready to be connected to Appwrite collections next."
      />

      {featuredProducts.slice(0, 3).map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}

      <View className="rounded-[28px] bg-white p-5 shadow-soft">
        <SectionHeading
          eyebrow="Tracking"
          title="Post-sale journey"
          description="ToyyibPay and TrackingMore can plug into this flow after you configure your API keys."
        />

        <View className="mt-4 gap-3">
          {orders.map((order) => (
            <View key={order.id} className="rounded-[22px] bg-slate-50 p-4">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-base font-semibold text-slate-900">{order.productTitle}</Text>
                  <Text className="mt-1 text-sm text-slate-500">
                    {order.courier} • {order.trackingNumber}
                  </Text>
                </View>
                <StatusPill
                  label={order.status}
                  tone={order.status === 'Delivered' ? 'green' : order.status === 'Shipped' ? 'amber' : 'slate'}
                />
              </View>
            </View>
          ))}
        </View>

        <Link href="/(tabs)/browse" className="mt-5 text-base font-semibold text-brand-700">
          Explore the full marketplace
        </Link>
      </View>
    </ScrollView>
  );
}
