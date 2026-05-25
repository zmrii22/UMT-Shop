import { Models } from 'appwrite';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { account, hasAppwriteConfig } from '@/lib/appwrite';
import { AuthUser } from '@/lib/types';

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const demoUser: AuthUser = {
  id: 'demo-user',
  name: 'Nurul Athirah',
  email: 'nurul.athirah@student.umt.edu.my',
  verified: true,
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const mapAccount = (session: Models.User<Models.Preferences>): AuthUser => ({
  id: session.$id,
  name: session.name || 'UMT Student',
  email: session.email,
  verified: session.emailVerification,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      if (!hasAppwriteConfig || !account) {
        setUser(demoUser);
        setLoading(false);
        return;
      }

      try {
        const current = await account.get();
        if (active) {
          setUser(mapAccount(current));
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login: async (email: string, password: string) => {
        if (!hasAppwriteConfig || !account) {
          setUser({
            ...demoUser,
            email,
            name: email.split('@')[0].replace('.', ' '),
          });
          return;
        }

        await account.createEmailPasswordSession(email, password);
        const current = await account.get();
        setUser(mapAccount(current));
      },
      logout: async () => {
        if (!hasAppwriteConfig || !account) {
          setUser(null);
          return;
        }

        await account.deleteSession('current');
        setUser(null);
      },
    }),
    [loading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
