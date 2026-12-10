import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { tokenStore } from '@/lib/auth';
import { api } from '@/lib/api';
import { initSocket, disconnectSocket } from '@/lib/socket';
import { API } from '@/lib/constants';

const AuthContext = createContext(null);

const DEMO_USERS = {
  student: {
    id: '8f3b7c21-6c84-4e3a-9214-b610f829c012',
    fullName: 'Aarav Mehta',
    email: 'aarav.mehta@univ.edu',
    rollNumber: '2026CS0412',
    role: 'student',
    status: 'active',
    hostelName: 'Nilgiri Residence Wing B',
    roomCode: 'B-204',
    bedCode: 'B-204-A',
    isDemo: true,
  },
  warden: {
    id: '22222222-2222-4222-8222-222222222202',
    fullName: 'Dr. Sunita Sharma',
    email: 's.sharma@univ.edu',
    rollNumber: 'WDN-NIL-01',
    role: 'warden',
    status: 'active',
    hostelName: 'Nilgiri & Vindhya Blocks',
    isDemo: true,
  },
  guard: {
    id: '22222222-2222-4222-8222-222222222204',
    fullName: 'Rajesh Verma',
    email: 'gate.north@univ.edu',
    rollNumber: 'SEC-MAIN-04',
    role: 'guard',
    status: 'active',
    hostelName: 'North Campus Main Gate',
    isDemo: true,
  },
  super_admin: {
    id: '22222222-2222-4222-8222-222222222201',
    fullName: 'Prof. Vikramaditya Rao',
    email: 'admin@univ.edu',
    rollNumber: 'ADM-001',
    role: 'super_admin',
    status: 'active',
    hostelName: 'University Campus Administration',
    isDemo: true,
  },
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const storedDemo = sessionStorage.getItem('opendoor_demo_role');
        if (storedDemo && DEMO_USERS[storedDemo]) {
          if (active) setUser(DEMO_USERS[storedDemo]);
          return;
        }
        if (localStorage.getItem('od_session_hint') !== '1') {
          return;
        }
        const { data } = await api.post(API.AUTH.REFRESH, undefined, { skipRefresh: true });
        if (!active || !data?.accessToken) return;
        tokenStore.set(data.accessToken);
        const profileRes = await api.get(API.USERS.PROFILE).catch(() => null);
        if (!active) return;
        setUser(data.user ?? profileRes?.data?.user ?? profileRes?.data ?? null);
        initSocket(data.accessToken);
      } catch {
        localStorage.removeItem('od_session_hint');
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post(API.AUTH.LOGIN, credentials, { skipRefresh: true });
    sessionStorage.removeItem('opendoor_demo_role');

    if (data.requiresMfa) {
      return data;
    }

    localStorage.setItem('od_session_hint', '1');
    tokenStore.set(data.accessToken);
    setUser(data.user);
    initSocket(data.accessToken);
    return data;
  }, []);

  const enterDemoRole = useCallback((role = 'student') => {
    const demoUser = DEMO_USERS[role] ?? DEMO_USERS.student;
    sessionStorage.setItem('opendoor_demo_role', demoUser.role);
    setUser(demoUser);
    return demoUser;
  }, []);

  const verifyMfa = useCallback(async ({ mfaToken, code }) => {
    const { data } = await api.post(
      API.AUTH.MFA_VERIFY,
      { mfaToken, code },
      { skipRefresh: true }
    );
    sessionStorage.removeItem('opendoor_demo_role');
    localStorage.setItem('od_session_hint', '1');
    tokenStore.set(data.accessToken);
    setUser(data.user);
    initSocket(data.accessToken);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      sessionStorage.removeItem('opendoor_demo_role');
      localStorage.removeItem('od_session_hint');
      await api.post(API.AUTH.LOGOUT, undefined, { skipRefresh: true });
    } catch {
      // Clear local state regardless
    } finally {
      tokenStore.clear();
      disconnectSocket();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, enterDemoRole, verifyMfa, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used inside <AuthProvider>');
  return ctx;
}
