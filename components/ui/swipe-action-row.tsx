import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

type SwipeActionRowProps = {
  children: ReactNode;
  actionLabel?: string;
  disabled?: boolean;
  onAction: () => void;
  onSwipeActiveChange?: (active: boolean) => void;
};

const ACTION_WIDTH = 92;

export function SwipeActionRow({ children, actionLabel = 'Delete', disabled, onAction, onSwipeActiveChange }: SwipeActionRowProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpen = useRef(false);
  const startX = useRef(0);

  const settleTo = (toValue: number) => {
    Animated.timing(translateX, {
      toValue,
      duration: 170,
      useNativeDriver: true,
    }).start(() => onSwipeActiveChange?.(false));
  };

  const close = () => {
    isOpen.current = false;
    settleTo(0);
  };

  const open = () => {
    if (disabled) return;
    isOpen.current = true;
    settleTo(-ACTION_WIDTH);
  };

  const shouldClaimSwipe = (dx: number, dy: number, vx = 0) => {
    if (disabled) return false;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const fastHorizontal = Math.abs(vx) > 0.25 && absDx > 4;
    return (absDx > 6 && absDx > absDy * 1.15) || fastHorizontal;
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => shouldClaimSwipe(gesture.dx, gesture.dy, gesture.vx),
      onMoveShouldSetPanResponderCapture: (_, gesture) => shouldClaimSwipe(gesture.dx, gesture.dy, gesture.vx),
      onPanResponderGrant: () => {
        startX.current = isOpen.current ? -ACTION_WIDTH : 0;
        onSwipeActiveChange?.(true);
      },
      onPanResponderMove: (_, gesture) => {
        if (disabled) return;
        const nextX = Math.max(-ACTION_WIDTH, Math.min(0, startX.current + gesture.dx));
        translateX.setValue(nextX);
      },
      onPanResponderRelease: (_, gesture) => {
        if (disabled) return;
        if (gesture.vx < -0.35 || gesture.dx < -24 || (isOpen.current && gesture.dx < 42)) {
          open();
        } else {
          close();
        }
      },
      onPanResponderTerminate: () => {
        close();
      },
    })
  ).current;

  const actionOpacity = translateX.interpolate({
    inputRange: [-ACTION_WIDTH, -12, 0],
    outputRange: [1, 0.3, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.shell}>
      <Animated.View style={[styles.actionLayer, { opacity: actionOpacity }]}>
        <Pressable
          style={[styles.action, disabled && styles.actionDisabled]}
          disabled={disabled}
          onPress={() => {
            onAction();
            close();
          }}
        >
          <Ionicons name="trash-outline" size={20} color={colors.white} />
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: 'transparent',
  },
  actionLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: ACTION_WIDTH,
    overflow: 'hidden',
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#ef4444',
  },
  actionDisabled: {
    backgroundColor: colors.slate500,
  },
  actionText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '900',
  },
});
