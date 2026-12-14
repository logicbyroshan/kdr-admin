import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ensureCsrfToken, panelApi } from '../api/client';

export interface PanelUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  role:
    | 'super_admin'
    | 'software_management'
    | 'content_manager'
    | 'marketing_manager'
    | 'marketing_executive'
    | 'sales_manager'
    | 'sales_executive'
    | 'mail_admin'
    | 'viewer'
    | (string & {});
  mfa_enabled: boolean;
  last_login: string | null;
  last_login_ip: string | null;
}

export interface SecurityPolicy {
  require_mfa_for_super_admin: boolean;
  max_failed_attempts: number;
  lockout_minutes: number;
  session_timeout_minutes: number;
  enforce_tablet_desktop_policy: boolean;
}

interface AuthContextValue {
  user: PanelUser | null;
  capabilities: Set<string>;
  policy: SecurityPolicy | null;
  mfaSetupRecommended: boolean;
  loading: boolean;
  can: (capability: string) => boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  capabilities: new Set(),
  policy: null,
  mfaSetupRecommended: false,
  loading: true,
  can: () => false,
  refreshSession: async () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<PanelUser | null>(null);
  const [capabilities, setCapabilities] = useState<Set<string>>(new Set());
  const [policy, setPolicy] = useState<SecurityPolicy | null>(null);
  const [mfaSetupRecommended, setMfaSetupRecommended] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      await ensureCsrfToken();
      const res = await panelApi.get<{
        user: PanelUser;
        capabilities: string[];
        policy: SecurityPolicy;
        mfa_setup_recommended: boolean;
      }>('/auth/me/');
      setUser(res.data.user);
      setCapabilities(new Set(res.data.capabilities || []));
      setPolicy(res.data.policy);
      setMfaSetupRecommended(Boolean(res.data.mfa_setup_recommended));
    } catch {
      setUser(null);
      setCapabilities(new Set());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const onAuthError = (ev: Event) => {
      const detail = (ev as CustomEvent<{ status?: number }>).detail;
      if (detail?.status === 401) {
        setUser(null);
        setCapabilities(new Set());
      }
    };
    window.addEventListener('kdr-panel:auth-error', onAuthError);
    return () => window.removeEventListener('kdr-panel:auth-error', onAuthError);
  }, []);

  const logout = useCallback(async () => {
    try {
      await panelApi.post('/auth/logout/');
    } finally {
      setUser(null);
      setCapabilities(new Set());
    }
  }, []);

  const can = useCallback((cap: string) => capabilities.has(cap), [capabilities]);

  return (
    <AuthContext.Provider
      value={{
        user,
        capabilities,
        policy,
        mfaSetupRecommended,
        loading,
        can,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

