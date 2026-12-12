import { useAuthContext } from '@/context/AuthContext';

/**
 * Convenience hook - exposes the auth context.
 * Usage: const { user, loading, login, logout } = useAuth();
 */
export default function useAuth() {
  return useAuthContext();
}
