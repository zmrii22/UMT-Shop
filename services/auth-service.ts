import AsyncStorage from '@react-native-async-storage/async-storage';
import CryptoJS from 'crypto-js';

import { getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import type { AppUser, SignupPayload, UserProfile } from '@/types/user';

const SESSION_KEY = 'umtshop-current-user';
const PREDEFINED_ADMIN_EMAIL = 'zamrihamzah22@gmail.com';
const PREDEFINED_ADMIN_PASSWORD = process.env.EXPO_PUBLIC_ADMIN_PASSWORD || '';
const PASSWORD_SECRET = process.env.EXPO_PUBLIC_PASSWORD_AES_SECRET || '';
const AES_KEY = CryptoJS.SHA256(PASSWORD_SECRET);
const AES_IV = CryptoJS.enc.Hex.parse('00000000000000000000000000000000');

function encryptPassword(password: string) {
  if (!PASSWORD_SECRET) {
    throw new Error('Configure EXPO_PUBLIC_PASSWORD_AES_SECRET in .env first.');
  }
  return `aes:${CryptoJS.AES.encrypt(password, AES_KEY, {
    iv: AES_IV,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  }).toString()}`;
}

function verifyPassword(storedPassword: string, inputPassword: string) {
  if (storedPassword.startsWith('aes:')) {
    if (!PASSWORD_SECRET) return false;
    try {
      const decrypted = CryptoJS.AES.decrypt(storedPassword.slice(4), AES_KEY, {
        iv: AES_IV,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
      }).toString(CryptoJS.enc.Utf8);
      return decrypted === inputPassword;
    } catch {
      return false;
    }
  }

  return storedPassword === inputPassword;
}

function createTemporaryPassword(email: string) {
  const seed = `${email}:${Date.now()}:${Math.random()}`;
  return `Tmp#${CryptoJS.SHA256(seed).toString().slice(0, 24)}`;
}

function getFirebaseAuthErrorMessage(message: string) {
  if (message.includes('EMAIL_NOT_FOUND')) {
    return 'Firebase Auth does not have this email yet. Please try again so the app can prepare the reset account.';
  }
  if (message.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
    return 'Firebase temporarily blocked reset emails for this account. Please wait a few minutes before requesting again.';
  }
  if (message.includes('INVALID_EMAIL')) {
    return 'Please enter a valid email address.';
  }
  if (message.includes('MISSING_EMAIL')) {
    return 'Please enter your email address.';
  }
  if (message.includes('OPERATION_NOT_ALLOWED')) {
    return 'Firebase password reset is disabled. Enable Email/Password provider in Firebase Authentication.';
  }
  if (message.includes('API_KEY_INVALID')) {
    return 'Firebase Web API key is invalid. Check EXPO_PUBLIC_FIREBASE_WEB_API_KEY in .env.';
  }
  return 'Unable to send password reset email. Please check Firebase Authentication settings.';
}

function ensureCampusEmail(email: string) {
  if (email.toLowerCase() === PREDEFINED_ADMIN_EMAIL) {
    return;
  }

  if (!email.toLowerCase().endsWith('@ocean.umt.edu.my')) {
    throw new Error('Please use your @ocean.umt.edu.my email address.');
  }
}

function mapFirebaseUser(user: UserProfile): AppUser {
  return {
    $id: String(user.user_id),
    user_id: String(user.user_id),
    full_name: user.full_name,
    email: user.email,
    phone_number: user.phone_number,
    password_hash: user.password_hash,
    profile_picture: user.profile_picture,
    faculty_department: user.faculty_department,
    is_verified: user.is_verified,
    created_at: user.created_at,
    name: user.full_name,
    role: user.role ?? 'buyer',
    status: user.status ?? 'active',
    expo_push_token: user.expo_push_token ?? '',
    presence_status: user.presence_status ?? 'offline',
    last_seen: user.last_seen ?? '',
  };
}

export async function getCurrentUser(): Promise<AppUser | null> {
  try {
    const rawUser = await AsyncStorage.getItem(SESSION_KEY);
    return rawUser ? (JSON.parse(rawUser) as AppUser) : null;
  } catch {
    return null;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<AppUser> {
  if (!isFirebaseConfigured) {
    throw new Error('Configure EXPO_PUBLIC_FIREBASE_DATABASE_URL in .env first.');
  }

  if (PREDEFINED_ADMIN_PASSWORD && email.toLowerCase() === PREDEFINED_ADMIN_EMAIL && password === PREDEFINED_ADMIN_PASSWORD) {
    const users = await getCollection<UserProfile>('users');
    const existingAdmin = users.find((user) => user.email.toLowerCase() === PREDEFINED_ADMIN_EMAIL);

    if (existingAdmin) {
      await updateDocument<UserProfile>('users', existingAdmin.user_id, {
        role: 'admin',
        status: 'active',
        is_verified: true,
        presence_status: 'online',
        last_seen: new Date().toISOString(),
      });
      const adminUser = mapFirebaseUser({
        ...existingAdmin,
        role: 'admin',
        status: 'active',
        is_verified: true,
        presence_status: 'online',
        last_seen: new Date().toISOString(),
      });
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(adminUser));
      return adminUser;
    }

    const newAdmin: UserProfile = {
      user_id: await getNextNumericId('users', 'user_id', 0),
      full_name: 'Predefined Admin',
      email: PREDEFINED_ADMIN_EMAIL,
      phone_number: '',
      password_hash: encryptPassword(PREDEFINED_ADMIN_PASSWORD),
      profile_picture: '',
      faculty_department: 'Admin',
      is_verified: true,
      created_at: new Date().toISOString(),
      role: 'admin',
      status: 'active',
      expo_push_token: '',
      presence_status: 'online',
      last_seen: new Date().toISOString(),
    };
    await setDocument('users', newAdmin.user_id, newAdmin);
    const appUser = mapFirebaseUser(newAdmin);
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(appUser));
    return appUser;
  }

  ensureCampusEmail(email);

  const users = await getCollection<UserProfile>('users');
  const existingUser = users.find((user) => user.email.toLowerCase() === email.toLowerCase());

  if (!existingUser) {
    throw new Error('No account was found for this email.');
  }

  if (existingUser.status === 'banned' || existingUser.status === 'suspended') {
    throw new Error('This account is currently restricted. Please contact support.');
  }

  if (!verifyPassword(existingUser.password_hash, password)) {
    throw new Error('Incorrect password.');
  }

  const appUser = mapFirebaseUser(existingUser);
  const now = new Date().toISOString();
  try {
    await updateDocument<UserProfile>('users', existingUser.user_id, {
      presence_status: 'online',
      last_seen: now,
    });
  } catch {
    // Presence ping should not block login.
  }
  appUser.presence_status = 'online';
  appUser.last_seen = now;
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(appUser));
  return appUser;
}

export async function signupWithEmail(payload: SignupPayload): Promise<AppUser> {
  if (!isFirebaseConfigured) {
    throw new Error('Configure EXPO_PUBLIC_FIREBASE_DATABASE_URL in .env first.');
  }

  ensureCampusEmail(payload.email);

  const users = await getCollection<UserProfile>('users');
  const duplicateUser = users.find((user) => user.email.toLowerCase() === payload.email.toLowerCase());
  const duplicatePhone = payload.phoneNumber
    ? users.find((user) => user.phone_number.replace(/\D/g, '') === payload.phoneNumber?.replace(/\D/g, ''))
    : null;

  if (duplicateUser) {
    throw new Error('This email is already registered.');
  }

  if (duplicatePhone) {
    throw new Error('This phone number is already registered.');
  }

  await createFirebaseAuthAccount(payload.email, payload.password);

  const nextUserId = await getNextNumericId('users', 'user_id', 0);
  const newUser: UserProfile = {
    user_id: nextUserId,
    full_name: payload.name,
    email: payload.email,
    phone_number: payload.phoneNumber ?? '',
    password_hash: encryptPassword(payload.password),
    profile_picture: '',
    faculty_department: payload.facultyDepartment ?? '',
    is_verified: true,
    created_at: new Date().toISOString(),
    role: 'buyer',
    status: 'active',
    expo_push_token: '',
    presence_status: 'online',
    last_seen: new Date().toISOString(),
  };

  await setDocument('users', nextUserId, newUser);

  const appUser = mapFirebaseUser(newUser);
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(appUser));
  return appUser;
}

export async function requestPasswordReset(email: string) {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_WEB_API_KEY;
  const normalizedEmail = email.trim().toLowerCase();

  if (!apiKey) {
    throw new Error('Add EXPO_PUBLIC_FIREBASE_WEB_API_KEY in .env to use Firebase password reset email templates.');
  }

  if (!isFirebaseConfigured) {
    throw new Error('Configure EXPO_PUBLIC_FIREBASE_DATABASE_URL in .env first.');
  }

  if (!normalizedEmail) {
    throw new Error('Please enter your registered email address.');
  }

  ensureCampusEmail(normalizedEmail);

  const users = await getCollection<UserProfile>('users');
  const appUser = users.find((user) => user.email.toLowerCase() === normalizedEmail);

  if (!appUser) {
    throw new Error('No account was found for this email in UMT Shop.');
  }

  if (appUser.status === 'banned' || appUser.status === 'suspended') {
    throw new Error('This account is currently restricted. Please contact support.');
  }

  await ensureFirebaseAuthMirrorAccount(normalizedEmail);

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestType: 'PASSWORD_RESET',
      email: normalizedEmail,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = String(body?.error?.message ?? '');
    throw new Error(getFirebaseAuthErrorMessage(message));
  }
}

export async function resetPasswordWithCode(oobCode: string, newPassword: string) {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_WEB_API_KEY;
  const sanitizedCode = oobCode.trim();

  if (!apiKey) {
    throw new Error('Add EXPO_PUBLIC_FIREBASE_WEB_API_KEY in .env to reset Firebase Auth passwords.');
  }

  if (!sanitizedCode) {
    throw new Error('Reset code is missing. Open the email link again or paste the full reset link.');
  }

  if (newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      oobCode: sanitizedCode,
      newPassword,
    }),
  });

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message = String(body?.error?.message ?? '');
    if (message.includes('EXPIRED_OOB_CODE')) {
      throw new Error('This reset link has expired. Please request a new password reset email.');
    }
    if (message.includes('INVALID_OOB_CODE')) {
      throw new Error('This reset link is invalid or already used. Please request a new one.');
    }
    throw new Error('Unable to reset password. Please request a new reset email and try again.');
  }

  const resetEmail = String(body?.email ?? '').trim().toLowerCase();
  if (!resetEmail) {
    throw new Error('Firebase reset succeeded, but no email was returned to sync the user table.');
  }

  const users = await getCollection<UserProfile>('users');
  const userRecord = users.find((user) => user.email.toLowerCase() === resetEmail);

  if (!userRecord) {
    throw new Error('Firebase password was reset, but this email was not found in the app users table.');
  }

  const encryptedPassword = encryptPassword(newPassword);
  await updateDocument<UserProfile>('users', userRecord.user_id, {
    password_hash: encryptedPassword,
  });

  const currentUser = await getCurrentUser();
  if (currentUser?.email.toLowerCase() === resetEmail) {
    await AsyncStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        ...currentUser,
        password_hash: encryptedPassword,
      })
    );
  }

  return resetEmail;
}

async function createFirebaseAuthAccount(email: string, password: string) {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_WEB_API_KEY;

  if (!apiKey) {
    return;
  }

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: false,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = String(body?.error?.message ?? '');
    if (message.includes('EMAIL_EXISTS')) {
      return;
    }
    console.warn('Firebase Auth mirror account was not created:', message || 'Unknown Firebase Auth error');
  }
}

async function ensureFirebaseAuthMirrorAccount(email: string) {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_WEB_API_KEY;

  if (!apiKey) {
    throw new Error('Add EXPO_PUBLIC_FIREBASE_WEB_API_KEY in .env to use Firebase password reset email templates.');
  }

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password: createTemporaryPassword(email),
      returnSecureToken: false,
    }),
  });

  if (response.ok) {
    return;
  }

  const body = await response.json().catch(() => null);
  const message = String(body?.error?.message ?? '');
  if (message.includes('EMAIL_EXISTS')) {
    return;
  }

  throw new Error(getFirebaseAuthErrorMessage(message));
}

export async function applyForAdmin(userId: string, reason: string) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const applicationId = await getNextNumericId('adminApplications', 'application_id', 8000);
  await setDocument('adminApplications', applicationId, {
    application_id: applicationId,
    user_id: userId,
    reason,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
}

export async function logoutCurrentUser() {
  const currentUser = await getCurrentUser();

  if (currentUser) {
    try {
      await updateDocument<UserProfile>('users', currentUser.user_id, {
        expo_push_token: '',
        presence_status: 'offline',
        last_seen: new Date().toISOString(),
      });
    } catch {
      // Logging out should still succeed even if the device is temporarily offline.
    }
  }

  await AsyncStorage.removeItem(SESSION_KEY);
}

type ProfileUpdatePayload = {
  full_name?: string;
  phone_number?: string;
  faculty_department?: string;
  profile_picture?: string;
  expo_push_token?: string;
};

export async function updateCurrentUserProfile(payload: ProfileUpdatePayload): Promise<AppUser> {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    throw new Error('No active user session found.');
  }

  await updateDocument<UserProfile>('users', currentUser.user_id, payload);

  const nextUser: AppUser = {
    ...currentUser,
    ...payload,
    name: payload.full_name ?? currentUser.name,
    full_name: payload.full_name ?? currentUser.full_name,
    phone_number: payload.phone_number ?? currentUser.phone_number,
    faculty_department: payload.faculty_department ?? currentUser.faculty_department,
    profile_picture: payload.profile_picture ?? currentUser.profile_picture,
  };

  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
  return nextUser;
}

export async function pingCurrentUserPresence(status: 'online' | 'offline' = 'online') {
  const currentUser = await getCurrentUser();
  if (!currentUser || !isFirebaseConfigured) {
    return;
  }

  const timestamp = new Date().toISOString();
  await updateDocument<UserProfile>('users', currentUser.user_id, {
    presence_status: status,
    last_seen: timestamp,
  });

  await AsyncStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      ...currentUser,
      presence_status: status,
      last_seen: timestamp,
    })
  );
}
