import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '@/components/product-card';
import { RecentSearchRow } from '@/components/recent-search-row';
import { useProducts } from '@/hooks/use-products';
import { useWishlist } from '@/hooks/use-wishlist';
import { CATEGORY_OPTIONS, getCategoryIcon } from '@/lib/marketplace';
import { colors } from '@/lib/theme';
import { countUnreadNotifications } from '@/services/notifications-service';
import { countUnreadThreads, listChatThreads } from '@/services/chat-service';
import { useAuth } from '@/hooks/use-auth';
import type { Product } from '@/types/product';
import {
  deleteRecentSearch,
  loadRecentSearches as loadStoredRecentSearches,
  saveRecentSearch as saveStoredRecentSearch,
} from '@/utils/recent-searches';

const HOME_FILTER_STORAGE_KEY = 'umtshop:saved-home-filter';
type SavedHomeFilter = 'Newest' | 'Price low-high' | 'Nearest campus pickup';
type FeedTab = 'Popular' | 'Recommended for you';

function applySavedFilter(items: Product[], filter: SavedHomeFilter) {
  const base = [...items];
  if (filter === 'Price low-high') {
    return base.sort((left, right) => left.price - right.price);
  }
  if (filter === 'Nearest campus pickup') {
    return base
      .filter((product) => product.meetupAvailable)
      .sort((left, right) => left.pickupSpot.localeCompare(right.pickupSpot));
  }
  return base.sort((left, right) => Number(right.product_id ?? 0) - Number(left.product_id ?? 0));
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { items: wishlistedItems } = useWishlist();
  const { products, isLoading, refresh } = useProducts();
  const [searchInput, setSearchInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [darkPreview, setDarkPreview] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadChats, setUnreadChats] = useState(0);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [savedFilter, setSavedFilter] = useState<SavedHomeFilter>('Newest');
  const [feedTab, setFeedTab] = useState<FeedTab>('Popular');
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [chatSignal, setChatSignal] = useState<{ productIds: string[]; sellerIds: string[] }>({
    productIds: [],
    sellerIds: [],
  });
  const searchInputRef = useRef<TextInputInstance | null>(null);
  const banners = useMemo(
    () => [
      {
        title: 'Campus Deals, Zero Guesswork',
        subtitle: 'Browse verified student listings with escrow protection.',
        pillOne: 'Escrow Protected',
        pillTwo: 'Students Only',
      },
      {
        title: 'Sell From Your Hostel',
        subtitle: 'List books, devices, and dorm items in minutes.',
        pillOne: 'C2C Selling',
        pillTwo: 'Fast Upload',
      },
      {
        title: 'Meetup Or Delivery',
        subtitle: 'Choose campus pickup or courier tracking after checkout.',
        pillOne: 'Tracking Ready',
        pillTwo: 'Safe Meetup',
      },
    ],
    []
  );

  const loadRecentSearches = useCallback(async () => {
    setRecentSearches(await loadStoredRecentSearches());
  }, []);

  useEffect(() => {
    void loadRecentSearches();

    AsyncStorage.getItem(HOME_FILTER_STORAGE_KEY)
      .then((stored) => {
        const value = String(stored ?? '');
        if (value === 'Newest' || value === 'Price low-high' || value === 'Nearest campus pickup') {
          setSavedFilter(value);
        }
      })
      .catch(() => setSavedFilter('Newest'));
  }, [loadRecentSearches]);

  useFocusEffect(
    useCallback(() => {
      void loadRecentSearches();
    }, [loadRecentSearches])
  );

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      setUnreadChats(0);
      return;
    }

    const loadUnread = () => {
      countUnreadNotifications(user.user_id).then(setUnreadNotifications).catch(() => setUnreadNotifications(0));
      countUnreadThreads(user.user_id).then(setUnreadChats).catch(() => setUnreadChats(0));
    };

    loadUnread();
    const interval = setInterval(loadUnread, 3000);
    return () => clearInterval(interval);
  }, [user?.user_id]);

  useEffect(() => {
    if (!user?.user_id) {
      setChatSignal({ productIds: [], sellerIds: [] });
      return;
    }

    listChatThreads(user.user_id)
      .then((threads) => {
        const productIds = Array.from(
          new Set(
            threads
              .map((thread) => String(thread.productId ?? ''))
              .filter((value) => value && !value.startsWith('support-') && !value.startsWith('dispute-') && !value.startsWith('report-'))
          )
        );
        const sellerIds = Array.from(new Set(threads.map((thread) => String(thread.sellerId ?? '')).filter(Boolean)));
        setChatSignal({ productIds, sellerIds });
      })
      .catch(() => setChatSignal({ productIds: [], sellerIds: [] }));
  }, [user?.user_id]);

  const saveRecentSearch = async (query: string) => {
    const sanitized = query.trim();
    if (!sanitized) return;
    setRecentSearches(await saveStoredRecentSearch(sanitized));
  };

  const handleDeleteRecentSearch = async (term: string) => {
    setRecentSearches(await deleteRecentSearch(term));
  };

  const handleOpenSearch = async (query: string) => {
    const term = query.trim();
    if (!term) {
      searchInputRef.current?.focus();
      setIsSearchFocused(true);
      return;
    }
    await saveRecentSearch(term);
    setIsSearchFocused(false);
    setSearchInput(term);
    router.push({
      pathname: '/search' as never,
      params: { q: term } as never,
    });
  };

  const categories = useMemo(() => {
    const productCategories = Array.from(new Set(products.map((product) => product.category)));
    const seededCategories = CATEGORY_OPTIONS.map((category) => category.label);
    return ['All', ...Array.from(new Set([...seededCategories, ...productCategories]))];
  }, [products]);

  const categoryProducts = useMemo(() => {
    return products.filter((product) => selectedCategory === 'All' || product.category === selectedCategory);
  }, [products, selectedCategory]);
  const recommendedProducts = useMemo(() => {
    if (!user?.user_id) {
      return applySavedFilter(
        categoryProducts.filter((product) => product.stock > 0 && product.status !== 'sold'),
        savedFilter
      ).slice(0, 24);
    }

    const wishlistedCategorySet = new Set(
      wishlistedItems.map((item) => String(item.category ?? '')).filter(Boolean)
    );
    const wishlistedWordSet = new Set(
      wishlistedItems
        .flatMap((item) => item.name.toLowerCase().split(/\s+/))
        .filter((word) => word.length >= 3)
    );
    const chattedProductIds = new Set(chatSignal.productIds.map((id) => String(id)));
    const chattedSellerIds = new Set(chatSignal.sellerIds.map((id) => String(id)));
    const wishlistedIds = new Set(wishlistedItems.map((item) => String(item.$id)));

    return products
      .filter((product) => product.stock > 0 && product.status !== 'sold')
      .filter((product) => !wishlistedIds.has(String(product.$id)))
      .map((product) => {
        let score = 0;
        score += Number(product.views ?? 0) * 0.05;
        score += Number(product.saves ?? 0) * 0.15;

        if (wishlistedCategorySet.has(String(product.category ?? ''))) score += 6;
        if (chattedSellerIds.has(String(product.seller_id))) score += 4;
        if (chattedProductIds.has(String(product.$id))) score += 7;
        if (product.meetupAvailable) score += 1.5;

        const lowerName = product.name.toLowerCase();
        if (Array.from(wishlistedWordSet).some((word) => lowerName.includes(word))) score += 3;

        return { product, score };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, 6)
      .map((entry) => entry.product);
  }, [categoryProducts, chatSignal.productIds, chatSignal.sellerIds, products, savedFilter, user?.user_id, wishlistedItems]);
  const popularProducts = useMemo(
    () => applySavedFilter(categoryProducts, savedFilter),
    [categoryProducts, savedFilter]
  );
  const recommendedFeedProducts = useMemo(() => {
    const source = recommendedProducts.filter((product) => selectedCategory === 'All' || product.category === selectedCategory);
    return applySavedFilter(source, savedFilter);
  }, [recommendedProducts, savedFilter, selectedCategory]);
  const visibleProducts = feedTab === 'Popular' ? popularProducts : recommendedFeedProducts;

  const heroTitle = selectedCategory === 'All' ? 'Trusted Campus Deals' : `${selectedCategory} Finds`;
  const heroSubtitle = 'Buy and sell safely inside the UMT student community.';
  const bannerWidth = Math.max(280, width - 40);
  const recentSuggestions = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    if (!query) {
      return recentSearches;
    }
    return recentSearches.filter((entry) => entry.toLowerCase().includes(query));
  }, [recentSearches, searchInput]);

  const handleSelectSavedFilter = async (filter: SavedHomeFilter) => {
    setSavedFilter(filter);
    await AsyncStorage.setItem(HOME_FILTER_STORAGE_KEY, filter);
  };

  return (
    <View style={[styles.screen, darkPreview && styles.screenDark]}>
      <StatusBar style={darkPreview ? 'light' : 'dark'} />
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        style={styles.list}
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 168, gap: 10 }}
        data={visibleProducts}
        keyExtractor={(item) => item.$id}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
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
          <View style={[styles.headerGroup, { paddingTop: insets.top + 8 }]}>
            <View style={styles.topBar}>
              <Pressable style={styles.iconButton} onPress={() => setDarkPreview((value) => !value)}>
                <Ionicons name={darkPreview ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.ink} />
              </Pressable>
              <Text style={styles.brand}>umtshop</Text>
              <View style={styles.topRightActions}>
                <Pressable style={styles.iconButton} onPress={() => router.push('/messages' as never)}>
                  <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.ink} />
                  {unreadChats ? <View style={styles.headerBadge}><Text style={styles.headerBadgeText}>{unreadChats > 99 ? '99+' : unreadChats}</Text></View> : null}
                </Pressable>
                <Pressable style={styles.iconButton} onPress={() => router.push('/notifications')}>
                  <Ionicons name="notifications-outline" size={22} color={colors.ink} />
                  {unreadNotifications ? <View style={styles.headerBadge}><Text style={styles.headerBadgeText}>{unreadNotifications > 99 ? '99+' : unreadNotifications}</Text></View> : null}
                </Pressable>
              </View>
            </View>

            <View style={styles.searchArea}>
              <View style={styles.searchRow}>
                <View style={[styles.searchBox, isSearchFocused && recentSuggestions.length > 0 && styles.searchBoxWithRecent]}>
                  <Ionicons name="search-outline" size={18} color={colors.slate500} />
                  <TextInput
                    ref={searchInputRef}
                    value={searchInput}
                    onChangeText={setSearchInput}
                    onFocus={() => setIsSearchFocused(true)}
                    onBlur={() => {
                      setTimeout(() => setIsSearchFocused(false), 160);
                    }}
                    onSubmitEditing={() => {
                      void handleOpenSearch(searchInput);
                    }}
                    placeholder="Search products"
                    placeholderTextColor={colors.slate400}
                    style={styles.searchInput}
                    returnKeyType="search"
                  />
                  {searchInput ? (
                    <Pressable style={styles.clearSearchButton} onPress={() => setSearchInput('')}>
                      <Ionicons name="close-outline" size={18} color={colors.slate500} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={styles.searchActionButton}
                    onPress={() => {
                      void handleOpenSearch(searchInput);
                    }}
                  >
                    <Ionicons name="search-outline" size={17} color={colors.white} />
                  </Pressable>
                </View>
              </View>
              {isSearchFocused && recentSuggestions.length ? (
                <View style={styles.recentDropdown}>
                  <View style={styles.recentHeaderRow}>
                    <Text style={styles.recentLabel}>{searchInput.trim() ? 'Recent matches' : 'Recent searches'}</Text>
                    <Text style={styles.recentHint}>Expires in 24h</Text>
                  </View>
                  <View style={styles.recentColumn}>
                    {recentSuggestions.map((term) => (
                      <RecentSearchRow
                        key={term}
                        term={term}
                        onPress={() => void handleOpenSearch(term)}
                        onDelete={() => void handleDeleteRecentSearch(term)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
            </View>

            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              snapToInterval={bannerWidth + 12}
              decelerationRate="fast"
              contentContainerStyle={styles.bannerSlider}
              onMomentumScrollEnd={(event) => {
                const index = Math.round(event.nativeEvent.contentOffset.x / (bannerWidth + 12));
                setBannerIndex(Math.min(Math.max(index, 0), banners.length - 1));
              }}
            >
              {banners.map((banner) => (
                <View key={banner.title} style={[styles.heroCard, { width: bannerWidth }]}>
                  <View style={styles.heroGlowOne} />
                  <View style={styles.heroGlowTwo} />
                  <View style={styles.heroOverlay}>
                    <View style={styles.heroPills}>
                      <Text style={styles.heroPill}>{banner.pillOne}</Text>
                      <Text style={styles.heroPill}>{banner.pillTwo}</Text>
                    </View>
                    <Text style={styles.saleTitle}>{searchInput || selectedCategory !== 'All' ? heroTitle : banner.title}</Text>
                    <Text style={styles.saleSubtitle}>{searchInput || selectedCategory !== 'All' ? heroSubtitle : banner.subtitle}</Text>
                    <View style={styles.heroStats}>
                      <View style={styles.heroStatCard}>
                        <Text style={styles.heroStatValue}>{products.length}+</Text>
                        <Text style={styles.heroStatLabel}>Listings</Text>
                      </View>
                      <View style={styles.heroStatCard}>
                        <Text style={styles.heroStatValue}>24/7</Text>
                        <Text style={styles.heroStatLabel}>Browse</Text>
                      </View>
                    </View>
                    <Pressable
                      style={styles.heroButton}
                      onPress={() => {
                        setSelectedCategory('All');
                      }}
                    >
                      <Text style={styles.heroButtonText}>Explore Deals</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.bannerDots}>
              {banners.map((banner, index) => (
                <Pressable
                  key={banner.title}
                  style={[styles.dot, bannerIndex === index && styles.dotActive]}
                  onPress={() => setBannerIndex(index)}
                />
              ))}
            </View>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Categories</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesRow}>
              {categories.map((category) => {
                const active = selectedCategory === category;

                return (
                  <Pressable
                    key={category}
                    style={[styles.categoryCard, active && styles.categoryCardActive]}
                    onPress={() => setSelectedCategory(category)}
                  >
                    <View style={[styles.categoryIconWrap, active && styles.categoryIconWrapActive]}>
                      <Ionicons
                        name={getCategoryIcon(category)}
                        size={22}
                        color={active ? colors.white : colors.ink}
                      />
                    </View>
                    <Text style={[styles.categoryLabel, active && styles.categoryLabelActive]}>{category}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sectionRow}>
              <View style={styles.feedTabs}>
                {(['Popular', 'Recommended for you'] as const).map((tab) => {
                  const active = feedTab === tab;
                  return (
                    <Pressable key={tab} style={[styles.feedTabChip, active && styles.feedTabChipActive]} onPress={() => setFeedTab(tab)}>
                      <Text style={[styles.feedTabText, active && styles.feedTabTextActive]}>{tab}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable style={styles.filterIconButton} onPress={() => setIsFilterMenuOpen((value) => !value)}>
                <Ionicons name="options-outline" size={18} color={colors.ink} />
              </Pressable>
            </View>

            <Text style={styles.resultText}>
              {visibleProducts.length} item{visibleProducts.length === 1 ? '' : 's'} ready to browse
            </Text>
          </View>
        }
        renderItem={({ item }) => <ProductCard product={item} />}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptyText}>Try another keyword or choose a different category.</Text>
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
            {(['Newest', 'Price low-high', 'Nearest campus pickup'] as const).map((filter) => {
              const active = savedFilter === filter;
              return (
                <Pressable
                  key={filter}
                  style={styles.filterMenuItem}
                  onPress={() => {
                    void handleSelectSavedFilter(filter);
                    setIsFilterMenuOpen(false);
                  }}
                >
                  <Text style={[styles.filterMenuText, active && styles.filterMenuTextActive]}>{filter}</Text>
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
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  list: {
    flex: 1,
  },
  headerGroup: {
    gap: 22,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  screenDark: {
    backgroundColor: '#101418',
  },
  iconButton: {
    height: 42,
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: colors.white,
  },
  brand: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
    textTransform: 'lowercase',
  },
  topRightActions: {
    flexDirection: 'row',
    gap: 8,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchArea: {
    zIndex: 20,
  },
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
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
  },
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
  recentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  recentLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate500,
  },
  recentHint: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.slate400,
  },
  recentColumn: {
    gap: 7,
  },
  headerBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 5,
  },
  headerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.white,
  },
  heroCard: {
    minHeight: 200,
    overflow: 'hidden',
    borderRadius: 32,
    backgroundColor: '#13241d',
  },
  bannerSlider: {
    gap: 12,
  },
  heroGlowOne: {
    position: 'absolute',
    top: -30,
    right: -10,
    height: 140,
    width: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(20,127,94,0.5)',
  },
  heroGlowTwo: {
    position: 'absolute',
    bottom: -40,
    left: -20,
    height: 160,
    width: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(239,125,87,0.26)',
  },
  heroOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingVertical: 18,
    backgroundColor: 'rgba(0,0,0,0.14)',
  },
  heroPills: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  heroPill: {
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 12,
    fontWeight: '700',
    color: colors.white,
  },
  saleTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.white,
  },
  saleSubtitle: {
    marginTop: 4,
    maxWidth: '85%',
    fontSize: 15,
    color: 'rgba(255,255,255,0.9)',
  },
  heroStats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  heroStatCard: {
    minWidth: 82,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  heroStatValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.white,
  },
  heroStatLabel: {
    marginTop: 4,
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
  },
  heroButton: {
    marginTop: 16,
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: colors.white,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  heroButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  bannerDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    width: 8,
    borderRadius: 4,
    backgroundColor: '#d2d6db',
  },
  dotActive: {
    width: 24,
    backgroundColor: colors.ink,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  resultText: {
    marginTop: -10,
    fontSize: 14,
    color: colors.slate500,
  },
  categoriesRow: {
    gap: 14,
    paddingRight: 10,
  },
  feedTabs: {
    flexDirection: 'row',
    gap: 8,
  },
  feedTabChip: {
    borderRadius: 999,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  feedTabChipActive: {
    backgroundColor: colors.brand600,
  },
  feedTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand700,
  },
  feedTabTextActive: {
    color: colors.white,
  },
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
  categoryCard: {
    alignItems: 'center',
    gap: 10,
    width: 78,
  },
  categoryCardActive: {
    transform: [{ translateY: -2 }],
  },
  categoryIconWrap: {
    height: 56,
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.white,
  },
  categoryIconWrapActive: {
    backgroundColor: colors.brand600,
  },
  categoryLabel: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '500',
    color: colors.slate600,
  },
  categoryLabelActive: {
    fontWeight: '700',
    color: colors.brand700,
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
