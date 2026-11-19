import { updateCurrentUserProfile } from '@/services/auth-service';

export async function registerForExpoPushNotifications() {
  await updateCurrentUserProfile({ expo_push_token: '' });
  return '';
}

export async function sendExpoPushNotification() {
  return;
}
