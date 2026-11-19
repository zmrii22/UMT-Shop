import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

type RecentSearchRowProps = {
  term: string;
  onPress: () => void;
  onDelete: () => void;
};

export function RecentSearchRow({ term, onPress, onDelete }: RecentSearchRowProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const didSwipeDelete = useRef(false);

  const resetPosition = () => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      damping: 18,
      stiffness: 220,
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dx < -8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35,
      onPanResponderMove: (_, gesture) => {
        translateX.setValue(Math.max(-86, Math.min(0, gesture.dx)));
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -72 || gesture.vx < -1.1) {
          didSwipeDelete.current = true;
          Animated.timing(translateX, {
            toValue: -110,
            duration: 130,
            useNativeDriver: true,
          }).start(() => {
            onDelete();
            translateX.setValue(0);
            setTimeout(() => {
              didSwipeDelete.current = false;
            }, 80);
          });
          return;
        }
        resetPosition();
      },
      onPanResponderTerminate: resetPosition,
    })
  ).current;

  return (
    <View style={styles.shell}>
      <View style={styles.deleteBackground}>
        <Ionicons name="trash-outline" size={18} color={colors.white} />
        <Text style={styles.deleteText}>Delete</Text>
      </View>
      <Animated.View style={[styles.foreground, { transform: [{ translateX }] }]} {...panResponder.panHandlers}>
        <Pressable
          style={styles.pressable}
          onPress={() => {
            if (!didSwipeDelete.current) {
              onPress();
            }
          }}
        >
          <View style={styles.iconBubble}>
            <Ionicons name="time-outline" size={14} color={colors.brand700} />
          </View>
          <Text numberOfLines={1} style={styles.termText}>
            {term}
          </Text>
          <Pressable
            hitSlop={10}
            style={styles.smallDeleteButton}
            onPress={(event) => {
              event.stopPropagation();
              onDelete();
            }}
          >
            <Ionicons name="close-outline" size={16} color={colors.slate500} />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    minHeight: 46,
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#fee2e2',
  },
  deleteBackground: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingRight: 16,
    backgroundColor: '#ef4444',
  },
  deleteText: { fontSize: 12, fontWeight: '900', color: colors.white },
  foreground: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
  },
  pressable: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  iconBubble: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.brand50,
  },
  termText: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.ink },
  smallDeleteButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.white,
  },
});
