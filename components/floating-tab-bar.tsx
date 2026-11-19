import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { colors, shadows } from '@/lib/theme';
import { listMyOrders, listSellerOrders } from '@/services/orders-service';

const ICONS = {
  home: 'home-outline',
  wishlist: 'heart-outline',
  sell: 'add',
  cart: 'bag-handle-outline',
  profile: 'person-circle-outline',
} as const;

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { user, isLoggedIn } = useAuth();
  const { totalItems: cartCount } = useCart();
  const { totalItems: wishlistCount } = useWishlist();
  const [profileBadgeCount, setProfileBadgeCount] = useState(0);
  const barWidth = Math.min(width - 28, 420);
  const slotWidth = (barWidth - 20) / state.routes.length;
  const isSellFocused = state.routes[state.index]?.name === 'sell';
  const translateX = useSharedValue(state.index * slotWidth);
  const activePillOpacity = useSharedValue(isSellFocused ? 0 : 1);
  const sellScale = useSharedValue(isSellFocused ? 1.04 : 1);
  const cartBadgeScale = useSharedValue(1);
  const wishlistBadgeScale = useSharedValue(1);
  const profileBadgeScale = useSharedValue(1);

  useEffect(() => {
    translateX.value = withTiming(state.index * slotWidth, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
    });
    activePillOpacity.value = withTiming(isSellFocused ? 0 : 1, {
      duration: 120,
      easing: Easing.out(Easing.quad),
    });
    sellScale.value = withSpring(isSellFocused ? 1.04 : 1, {
      damping: 16,
      stiffness: 260,
      mass: 0.6,
    });
  }, [activePillOpacity, isSellFocused, sellScale, slotWidth, state.index, translateX]);

  useEffect(() => {
    if (cartCount > 0) {
      cartBadgeScale.value = withSequence(withSpring(1.2), withSpring(1));
    }
  }, [cartBadgeScale, cartCount]);

  useEffect(() => {
    if (wishlistCount > 0) {
      wishlistBadgeScale.value = withSequence(withSpring(1.2), withSpring(1));
    }
  }, [wishlistBadgeScale, wishlistCount]);

  useEffect(() => {
    if (profileBadgeCount > 0) {
      profileBadgeScale.value = withSequence(withSpring(1.2), withSpring(1));
    }
  }, [profileBadgeCount, profileBadgeScale]);

  useEffect(() => {
    if (!isLoggedIn || !user) {
      setProfileBadgeCount(0);
      return;
    }

    const loadProfileBadge = async () => {
      const [buyerOrders, sellerOrders] = await Promise.all([
        listMyOrders(user.user_id),
        listSellerOrders(user.user_id),
      ]);

      const buyerPending = buyerOrders.filter((order) =>
        ['Pending', 'Paid', 'Packed', 'Shipped'].includes(order.status)
      ).length;
      const sellerPending = sellerOrders.filter((order) =>
        ['Paid', 'Packed', 'Shipped'].includes(order.status)
      ).length;
      setProfileBadgeCount(buyerPending + sellerPending);
    };

    void loadProfileBadge();
    const interval = setInterval(() => void loadProfileBadge(), 5000);
    return () => clearInterval(interval);
  }, [isLoggedIn, state.index, user]);

  const activeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: activePillOpacity.value,
    width: slotWidth,
  }));
  const sellButtonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: sellScale.value }],
  }));
  const cartBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: cartBadgeScale.value }],
  }));
  const wishlistBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: wishlistBadgeScale.value }],
  }));
  const profileBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: profileBadgeScale.value }],
  }));

  const badgesByRoute = useMemo(
    () => ({
      cart: cartCount,
      wishlist: wishlistCount,
      profile: profileBadgeCount,
    }),
    [cartCount, profileBadgeCount, wishlistCount]
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, { width: barWidth }]}>
        <Animated.View style={[styles.activePill, activeStyle]} />

        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const options = descriptors[route.key].options;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;
          const iconName = ICONS[route.name as keyof typeof ICONS] ?? 'ellipse-outline';
          const isSell = route.name === 'sell';
          const badgeCount = badgesByRoute[route.name as keyof typeof badgesByRoute] ?? 0;
          const badgeStyle =
            route.name === 'cart'
              ? cartBadgeStyle
              : route.name === 'wishlist'
                ? wishlistBadgeStyle
                : profileBadgeStyle;

          return (
            <Pressable
              key={route.key}
              style={[styles.tabButton, { width: slotWidth }]}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });

                if (!isFocused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
            >
              {isSell ? (
                <View style={styles.sellShell}>
                  <View style={[styles.sellHalo, isFocused && styles.sellHaloActive]} />
                  <Animated.View style={[styles.sellButton, sellButtonStyle, isFocused && styles.sellButtonActive]}>
                    <Ionicons color={colors.white} name={iconName} size={24} />
                  </Animated.View>
                </View>
              ) : (
                <View style={styles.iconWrap}>
                  <Ionicons
                    color={isFocused ? colors.brand700 : colors.slate500}
                    name={iconName}
                    size={20}
                  />
                  {badgeCount ? (
                    <Animated.View style={[styles.badge, badgeStyle]}>
                      <Text style={styles.badgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
                    </Animated.View>
                  ) : null}
                </View>
              )}
              {!isSell ? <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{label}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: 0,
    bottom: 12,
    left: 0,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.96)',
    padding: 10,
    ...shadows.card,
  },
  activePill: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    left: 10,
    borderRadius: 999,
    backgroundColor: colors.brand100,
  },
  tabButton: {
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellShell: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -8,
  },
  sellHalo: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(20,127,94,0.12)',
  },
  sellHaloActive: {
    backgroundColor: 'rgba(239,125,87,0.18)',
  },
  sellButton: {
    height: 58,
    width: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 29,
    backgroundColor: colors.brand600,
    ...shadows.card,
  },
  sellButtonActive: {
    backgroundColor: colors.coral,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate500,
  },
  tabLabelActive: {
    color: colors.brand700,
  },
  badge: {
    position: 'absolute',
    top: -8,
    right: -14,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
  },
});
