import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { AppState } from 'react-native';

import { getCurrentUser, loginWithEmail, logoutCurrentUser, pingCurrentUserPresence, signupWithEmail } from '@/services/auth-service';
import { registerForExpoPushNotifications } from '@/services/push-service';
import { useCartStore } from '@/store/cart-store';
import { useWishlistStore } from '@/store/wishlist-store';
import type { AppUser, SignupPayload } from '@/types/user';

type AuthContextValue = {
  isLoading: boolean;
  isLoggedIn: boolean;
  user: AppUser | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (payload: SignupPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const router = useRouter();
  const segments = useSegments();
  const setCartActiveUser = useCartStore((state) => state.setActiveUser);
  const setWishlistActiveUser = useWishlistStore((state) => state.setActiveUser);
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = async () => {
    setIsLoading(true);

    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshSession();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      const inAdminGroup = segments[0] === '(admin)';
      const isAdmin = user?.role === 'admin';
      const adminAllowedOutsideGroup = segments[0] === 'chat' || segments[0] === 'messages';

      if (user && isAdmin && !inAdminGroup && !adminAllowedOutsideGroup) {
        router.replace('/(admin)/dashboard');
        return;
      }

      if (user && !isAdmin && inAdminGroup) {
        router.replace('/(tabs)/home');
      }
    }
  }, [isLoading, router, segments, user]);

  useEffect(() => {
    setCartActiveUser(user?.user_id ?? null);
    setWishlistActiveUser(user?.user_id ?? null);
  }, [setCartActiveUser, setWishlistActiveUser, user?.user_id]);

  useEffect(() => {
    if (!user?.user_id) {
      return;
    }

    void pingCurrentUserPresence('online').catch(() => undefined);
    const interval = setInterval(() => {
      void pingCurrentUserPresence('online').catch(() => undefined);
    }, 60_000);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void pingCurrentUserPresence('online').catch(() => undefined);
      }
      if (state === 'background' || state === 'inactive') {
        void pingCurrentUserPresence('offline').catch(() => undefined);
      }
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [user?.user_id]);

  useEffect(() => {
    if (!user?.user_id) {
      return;
    }

    let cancelled = false;
    registerForExpoPushNotifications()
      .then((token) => {
        if (!cancelled && token && token !== user.expo_push_token) {
          setUser((current) => (current ? { ...current, expo_push_token: token } : current));
        }
      })
      .catch((error) => {
        console.warn('Push setup failed:', error instanceof Error ? error.message : error);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

  const value: AuthContextValue = {
    isLoading,
    isLoggedIn: Boolean(user),
    user,
    login: async (email, password) => {
      setIsLoading(true);
      try {
        const loggedInUser = await loginWithEmail(email, password);
        setUser(loggedInUser);
        await registerForExpoPushNotifications()
          .then((token) => {
            if (token) {
              setUser((current) => (current ? { ...current, expo_push_token: token } : current));
            }
          })
          .catch((error) => {
            console.warn('Push setup failed:', error instanceof Error ? error.message : error);
          });
      } finally {
        setIsLoading(false);
      }
    },
    signup: async (payload) => {
      setIsLoading(true);
      try {
        const registeredUser = await signupWithEmail(payload);
        setUser(registeredUser);
        await registerForExpoPushNotifications()
          .then((token) => {
            if (token) {
              setUser((current) => (current ? { ...current, expo_push_token: token } : current));
            }
          })
          .catch((error) => {
            console.warn('Push setup failed:', error instanceof Error ? error.message : error);
          });
      } finally {
        setIsLoading(false);
      }
    },
    logout: async () => {
      setIsLoading(true);
      try {
        await logoutCurrentUser();
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    },
    refreshSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuthContext must be used within AuthProvider.');
  }

  return context;
}
