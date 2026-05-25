import { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { CategoryChip } from '@/components/category-chip';
import { ProductCard } from '@/components/product-card';
import { categories, featuredProducts } from '@/lib/seed-data';

export default function BrowseScreen() {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');

  const filteredProducts = useMemo(() => {
    return featuredProducts.filter((product) => {
      const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
      const matchesQuery =
        query.trim().length === 0 ||
        product.title.toLowerCase().includes(query.toLowerCase()) ||
        product.description.toLowerCase().includes(query.toLowerCase());

      return matchesCategory && matchesQuery;
    });
  }, [query, selectedCategory]);

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, gap: 20 }}
    >
      <View className="rounded-[28px] bg-white p-5 shadow-soft">
        <Text className="text-2xl font-bold text-slate-900">Browse products</Text>
        <Text className="mt-2 text-sm leading-6 text-slate-600">
          Public browsing is open. Protected actions like wishlist, cart, and checkout can be gated behind login.
        </Text>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search textbooks, electronics, dorm items..."
          placeholderTextColor="#94a3b8"
          className="mt-4 rounded-[20px] border border-slate-200 bg-slate-50 px-4 py-4 text-base text-slate-900"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="flex-row gap-3">
          {categories.map((category) => (
            <CategoryChip
              key={category}
              label={category}
              active={category === selectedCategory}
              onPress={() => setSelectedCategory(category)}
            />
          ))}
        </View>
      </ScrollView>

      <View>
        {filteredProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}

        {filteredProducts.length === 0 ? (
          <View className="rounded-[28px] bg-white p-6 shadow-soft">
            <Text className="text-lg font-semibold text-slate-900">No products found</Text>
            <Text className="mt-2 text-sm leading-6 text-slate-600">
              Try another keyword or category. Once Appwrite is connected, this filter can query your live product
              collection.
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
