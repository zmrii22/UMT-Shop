import { getCollection, isFirebaseConfigured, setDocument } from '@/lib/firebase';

export type UserSettings = {
  notificationOrders: boolean;
  notificationDelivery: boolean;
  darkModeEnabled: boolean;
};

const DEFAULT_SETTINGS: UserSettings = {
  notificationOrders: true,
  notificationDelivery: true,
  darkModeEnabled: false,
};

export async function getUserSettings(userId: string): Promise<UserSettings> {
  if (!isFirebaseConfigured) {
    return DEFAULT_SETTINGS;
  }

  try {
    const settings = await getCollection<Record<string, unknown>>('userSettings');
    const record = settings.find((item) => String(item.user_id) === String(userId));

    if (!record) {
      return DEFAULT_SETTINGS;
    }

    return {
      notificationOrders: Boolean(record.notification_orders ?? DEFAULT_SETTINGS.notificationOrders),
      notificationDelivery: Boolean(record.notification_delivery ?? DEFAULT_SETTINGS.notificationDelivery),
      darkModeEnabled: Boolean(record.dark_mode_enabled ?? DEFAULT_SETTINGS.darkModeEnabled),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveUserSettings(userId: string, settings: UserSettings) {
  if (!isFirebaseConfigured) {
    return;
  }

  await setDocument('userSettings', userId, {
    user_id: Number(userId),
    notification_orders: settings.notificationOrders,
    notification_delivery: settings.notificationDelivery,
    dark_mode_enabled: settings.darkModeEnabled,
  });
}
