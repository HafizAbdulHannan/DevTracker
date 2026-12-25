import {
  fetchReminderStatus,
  subscribePushEndpoint,
  unsubscribePushEndpoint,
} from '../services/api.js';

export function isBackgroundPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function enableBackgroundPush(existingVapidKey = '') {
  if (!isBackgroundPushSupported()) {
    throw new Error('Background push notifications are not supported in this browser.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Browser notification permission was denied. Allow notifications in browser site settings.');
  }

  let vapidKey = existingVapidKey;
  if (!vapidKey) {
    const status = await fetchReminderStatus();
    vapidKey = status.vapidPublicKey;
  }
  if (!vapidKey) {
    throw new Error('Server VAPID key is unavailable.');
  }

  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }

  const subJson = subscription.toJSON();
  return subscribePushEndpoint(subJson);
}

export async function disableBackgroundPush() {
  if (!isBackgroundPushSupported()) {
    return unsubscribePushEndpoint('');
  }

  let endpoint = '';
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (registration) {
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }
    }
  } catch {
    // ignore browser unsubscribe errors and still clear server record
  }

  return unsubscribePushEndpoint(endpoint);
}

export async function syncBackgroundPushIfGranted() {
  if (!isBackgroundPushSupported() || Notification.permission !== 'granted') {
    return null;
  }
  try {
    const status = await fetchReminderStatus();
    if (!status?.vapidPublicKey) return status;
    await navigator.serviceWorker.register('/sw.js');
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(status.vapidPublicKey),
      });
    }
    await subscribePushEndpoint(subscription.toJSON());
    return status;
  } catch {
    return null;
  }
}
