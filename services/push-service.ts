import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { updateCurrentUserProfile } from '@/services/auth-service';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForExpoPushNotifications() {
  if (Platform.OS === 'web') {
    return '';
  }

  if (!Device.isDevice && Platform.OS !== 'android') {
    return '';
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'UMT Shop alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#147f5e',
      sound: 'default',
      showBadge: true,
    });
  }

  const existingPermission = await Notifications.getPermissionsAsync();
  let finalStatus = existingPermission.status;

  if (existingPermission.status !== 'granted') {
    const requestedPermission = await Notifications.requestPermissionsAsync();
    finalStatus = requestedPermission.status;
  }

  if (finalStatus !== 'granted') {
    return '';
  }

  const projectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    Constants.easConfig?.projectId ||
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.expoConfig?.extra?.projectId;

  if (!projectId) {
    throw new Error('No Expo projectId found. Add EXPO_PUBLIC_EAS_PROJECT_ID in .env from Expo dashboard or EAS project settings.');
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;

  await updateCurrentUserProfile({ expo_push_token: token });
  console.log('Expo push token registered:', token);
  return token;
}

export async function sendExpoPushNotification(params: {
  to?: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  if (!params.to || !params.to.startsWith('ExponentPushToken')) {
    return;
  }

  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: params.to,
      sound: 'default',
      channelId: 'default',
      priority: 'high',
      title: params.title,
      body: params.body,
      data: params.data ?? {},
    }),
  });

  const ticket = await response.json().catch(() => null);
  if (!response.ok || ticket?.data?.status === 'error') {
    const message = String(ticket?.data?.message ?? ticket?.errors?.[0]?.message ?? 'Expo push notification failed.');
    throw new Error(message);
  }
}
