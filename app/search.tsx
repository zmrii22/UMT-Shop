import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '@/components/product-card';
import { RecentSearchRow } from '@/components/recent-search-row';
import { useProducts } from '@/hooks/use-products';
import { colors } from '@/lib/theme';
import type { Product } from '@/types/product';
import {
  deleteRecentSearch,
  loadRecentSearches as loadStoredRecentSearches,
  saveRecentSearch as saveStoredRecentSearch,
} from '@/utils/recent-searches';

type SearchFilter = 'Newest' | 'Price low-high' | 'Price high-low' | 'Nearest campus pickup';

function applySearchFilter(items: Product[], filter: SearchFilter) {
  const base = [...items];
  if (filter === 'Price low-high') {
    return base.sort((left, right) => left.price - right.price);
  }
  if (filter === 'Price high-low') {
    return base.sort((left, right) => right.price - left.price);
  }
  if (filter === 'Nearest campus pickup') {
    return base
      .filter((product) => product.meetupAvailable)
      .sort((left, right) => left.pickupSpot.localeCompare(right.pickupSpot));
  }
  return base.sort((left, right) => Number(right.product_id ?? 0) - Number(left.product_id ?? 0));
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const insets = useSafeAreaInsets();
  const { products, isLoading, refresh } = useProducts();
  const [query, setQuery] = useState(String(params.q ?? ''));
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchFilter, setSearchFilter] = useState<SearchFilter>('Newest');
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const searchInputRef = useRef<TextInputInstance | null>(null);

  const loadRecentSearches = useCallback(async () => {
    setRecentSearches(await loadStoredRecentSearches());
  }, []);

  useEffect(() => {
    setQuery(String(params.q ?? ''));
  }, [params.q]);

  useEffect(() => {
    void loadRecentSearches();
  }, [loadRecentSearches]);

  useFocusEffect(
    useCallback(() => {
      void loadRecentSearches();
    }, [loadRecentSearches])
  );

  const saveRecentSearch = async (value: string) => {
    const term = value.trim();
    if (!term) return;
    setRecentSearches(await saveStoredRecentSearch(term));
  };

  const handleDeleteRecentSearch = async (term: string) => {
    setRecentSearches(await deleteRecentSearch(term));
  };

  const openSearch = async (value: string) => {
    const term = value.trim();
    if (!term) {
      searchInputRef.current?.focus();
      setIsSearchFocused(true);
      return;
    }
    await saveRecentSearch(term);
    setIsSearchFocused(false);
    setQuery(term);
    router.replace({
      pathname: '/search' as never,
      params: { q: term } as never,
    });
  };

  const recentSuggestions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return recentSearches;
    }
    return recentSearches.filter((entry) => entry.toLowerCase().includes(normalized));
  }, [query, recentSearches]);

  const searchedProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return [];
    }
    return products.filter((product) => {
      return (
        product.name.toLowerCase().includes(normalized) ||
        product.description.toLowerCase().includes(normalized) ||
        product.category.toLowerCase().includes(normalized)
      );
    });
  }, [products, query]);

  const visibleProducts = useMemo(
    () => applySearchFilter(searchedProducts, searchFilter),
    [searchFilter, searchedProducts]
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Search' }} />
      <FlatList
        style={styles.list}
        contentContainerStyle={{ padding: 16, paddingBottom: 120, paddingTop: insets.top + 6 }}
        data={visibleProducts}
        keyExtractor={(item) => item.$id}
        numColumns={2}
        columnWrapperStyle={{ gap: 10, marginBottom: 10 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            tintColor={colors.brand500}
            colors={[colors.brand500]}
            progressBackgroundColor={colors.white}
            title="Refreshing products..."
            onRefresh={refresh}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerGroup}>
            <View style={styles.searchArea}>
              <View style={styles.searchRow}>
                <View style={[styles.searchBox, isSearchFocused && recentSuggestions.length > 0 && styles.searchBoxWithRecent]}>
                  <Ionicons name="search-outline" size={18} color={colors.slate500} />
                  <TextInput
                    ref={searchInputRef}
                    value={query}
                    onChangeText={setQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onEndEditing={() => {
                      void saveRecentSearch(query);
                    }}
                    onBlur={() => setTimeout(() => setIsSearchFocused(false), 160)}
                    onSubmitEditing={() => {
                      void openSearch(query);
                    }}
                    placeholder="Search products"
                    placeholderTextColor={colors.slate400}
                    style={styles.searchInput}
                    returnKeyType="search"
                  />
                  {query ? (
                    <Pressable style={styles.clearSearchButton} onPress={() => setQuery('')}>
                      <Ionicons name="close-outline" size={18} color={colors.slate500} />
                    </Pressable>
                  ) : null}
                  <Pressable style={styles.searchActionButton} onPress={() => void openSearch(query)}>
                    <Ionicons name="search-outline" size={17} color={colors.white} />
                  </Pressable>
                </View>
              </View>
              {isSearchFocused && recentSuggestions.length ? (
                <View style={styles.recentDropdown}>
                  <View style={styles.recentHeaderRow}>
                    <Text style={styles.recentLabel}>{query.trim() ? 'Recent matches' : 'Recent searches'}</Text>
                    <Text style={styles.recentHint}>Expires in 24h</Text>
                  </View>
                  <View style={styles.recentColumn}>
                    {recentSuggestions.map((term) => (
                      <RecentSearchRow
                        key={term}
                        term={term}
                        onPress={() => void openSearch(term)}
                        onDelete={() => void handleDeleteRecentSearch(term)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
            </View>

            <View style={styles.filterRow}>
              <Text style={styles.resultText}>
                {query.trim()
                  ? `${visibleProducts.length} result${visibleProducts.length === 1 ? '' : 's'} for "${query.trim()}"`
                  : 'Type keyword to search'}
              </Text>
              <Pressable style={styles.filterIconButton} onPress={() => setIsFilterMenuOpen((value) => !value)}>
                <Ionicons name="options-outline" size={18} color={colors.ink} />
              </Pressable>
            </View>
          </View>
        }
        renderItem={({ item }) => <ProductCard product={item} />}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptyText}>Try another keyword or adjust the filter.</Text>
          </View>
        }
        ListFooterComponent={
          visibleProducts.length ? (
            <View style={styles.endFooter}>
              <Text style={styles.endFooterText}>No more products.</Text>
            </View>
          ) : undefined
        }
        showsVerticalScrollIndicator={false}
      />
      <Modal
        visible={isFilterMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsFilterMenuOpen(false)}
      >
        <Pressable style={styles.filterModalBackdrop} onPress={() => setIsFilterMenuOpen(false)}>
          <Pressable style={styles.filterModalCard} onPress={() => undefined}>
            <Text style={styles.filterModalTitle}>Sort & Filter</Text>
            {(['Newest', 'Price low-high', 'Price high-low', 'Nearest campus pickup'] as const).map((option) => {
              const active = option === searchFilter;
              return (
                <Pressable
                  key={option}
                  style={styles.filterMenuItem}
                  onPress={() => {
                    setSearchFilter(option);
                    setIsFilterMenuOpen(false);
                  }}
                >
                  <Text style={[styles.filterMenuText, active && styles.filterMenuTextActive]}>{option}</Text>
                  {active ? <Ionicons name="checkmark" size={16} color={colors.brand700} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  list: { flex: 1 },
  headerGroup: { gap: 0 },
  searchArea: { zIndex: 20 },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: colors.white,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderWidth: 0,
  },
  searchBoxWithRecent: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink },
  clearSearchButton: {
    height: 28,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
  },
  searchActionButton: {
    height: 36,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.brand600,
  },
  recentDropdown: {
    marginTop: -1,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#eef2f7',
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  recentHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  recentLabel: { fontSize: 12, fontWeight: '700', color: colors.slate500 },
  recentHint: { fontSize: 10, fontWeight: '800', color: colors.slate400 },
  recentColumn: { gap: 7 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  resultText: { flex: 1, fontSize: 14, color: colors.slate600 },
  filterIconButton: {
    height: 36,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  filterModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  filterModalCard: {
    borderRadius: 16,
    backgroundColor: colors.white,
    paddingTop: 10,
    paddingBottom: 8,
    overflow: 'hidden',
  },
  filterModalTitle: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
  },
  filterMenuItem: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  filterMenuText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  filterMenuTextActive: {
    color: colors.brand700,
    fontWeight: '800',
  },
  emptyCard: {
    marginTop: 8,
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.ink,
  },
  emptyText: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate600,
  },
  endFooter: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  endFooterText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate500,
  },
});
