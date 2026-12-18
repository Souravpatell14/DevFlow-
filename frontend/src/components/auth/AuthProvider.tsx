import { useCallback, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthContext } from '@/hooks/authContext';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { clearLastActiveProjectId } from '@/lib/projectSession';
import type { AuthUser, LoginInput, RegisterInput } from '@/types/auth';

async function purgeClientAuthCaches(): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.includes('api') || k.includes('workbox'))
          .map((k) => window.caches.delete(k))
      );
    } catch {
      // Ignore cache API restrictions
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user = null, isLoading, refetch } = useQuery<AuthUser | null>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await apiGet<{ user: AuthUser }>('/api/v1/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const res = await apiPost<{ user: AuthUser }>('/api/v1/auth/login', input);
      queryClient.setQueryData(['auth', 'me'], res.user);
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      return res.user;
    },
    [queryClient]
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthUser> => {
      const res = await apiPost<{ user: AuthUser }>('/api/v1/auth/register', input);
      queryClient.setQueryData(['auth', 'me'], res.user);
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      return res.user;
    },
    [queryClient]
  );

  const logout = useCallback(
    async (allDevices = false): Promise<void> => {
      try {
        await apiPost<{ ok: boolean }>(
          allDevices ? '/api/v1/auth/logout-all' : '/api/v1/auth/logout'
        );
      } finally {
        queryClient.clear();
        queryClient.setQueryData(['auth', 'me'], null);
        clearLastActiveProjectId();
        await purgeClientAuthCaches();
      }
    },
    [queryClient]
  );

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
