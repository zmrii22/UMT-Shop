import { Switch, Text, View, StyleSheet, ScrollView } from 'react-native';
import { useEffect, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { getUserSettings, saveUserSettings, type UserSettings } from '@/services/settings-service';

export default function SettingsScreen() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<UserSettings>({
    notificationOrders: true,
    notificationDelivery: true,
    darkModeEnabled: false,
  });

  useEffect(() => {
    if (!user) {
      return;
    }

    getUserSettings(user.user_id).then(setSettings).catch(() => undefined);
  }, [user]);

  const updateSetting = (key: keyof UserSettings, value: boolean) => {
    const nextSettings = { ...settings, [key]: value };
    setSettings(nextSettings);

    if (user) {
      saveUserSettings(user.user_id, nextSettings).catch(() => undefined);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.heading}>Preferences</Text>
        <View style={styles.row}>
          <View style={styles.textGroup}>
            <Text style={styles.label}>Order notifications</Text>
            <Text style={styles.caption}>Get alerts for payment success and new order updates.</Text>
          </View>
          <Switch
            value={settings.notificationOrders}
            onValueChange={(value) => updateSetting('notificationOrders', value)}
            trackColor={{ false: colors.slate200, true: colors.brand300 }}
            thumbColor={colors.white}
          />
        </View>

        <View style={styles.row}>
          <View style={styles.textGroup}>
            <Text style={styles.label}>Delivery notifications</Text>
            <Text style={styles.caption}>Be notified when tracking or parcel status changes.</Text>
          </View>
          <Switch
            value={settings.notificationDelivery}
            onValueChange={(value) => updateSetting('notificationDelivery', value)}
            trackColor={{ false: colors.slate200, true: colors.brand300 }}
            thumbColor={colors.white}
          />
        </View>

        <View style={styles.row}>
          <View style={styles.textGroup}>
            <Text style={styles.label}>Dark mode preview</Text>
            <Text style={styles.caption}>Save your display preference for the next UI pass.</Text>
          </View>
          <Switch
            value={settings.darkModeEnabled}
            onValueChange={(value) => updateSetting('darkModeEnabled', value)}
            trackColor={{ false: colors.slate200, true: colors.brand300 }}
            thumbColor={colors.white}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Support</Text>
        <Text style={styles.label}>Payment methods</Text>
        <Text style={styles.caption}>ToyyibPay bill creation can be enabled once category code and bill endpoint are added.</Text>
        <Text style={[styles.label, styles.topSpace]}>Help centre</Text>
        <Text style={styles.caption}>Use notifications, orders, and reviews to demo a full user-side ecommerce journey.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 22, backgroundColor: colors.white, padding: 18, gap: 18, ...shadows.card },
  heading: { fontSize: 18, fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  textGroup: { flex: 1, gap: 4 },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  caption: { fontSize: 14, lineHeight: 21, color: colors.slate600 },
  topSpace: { marginTop: 2 },
});
