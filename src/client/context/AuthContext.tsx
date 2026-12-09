import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';

export interface AuthVenueSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  currency?: string;
  industryPack?: string;
  themeConfig?: Record<string, any>;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: 'SUPER_ADMIN' | 'MERCHANT' | 'STAFF' | 'CUSTOMER';
  avatarUrl?: string | null;
  ownedVenues?: AuthVenueSummary[];
  staffVenues?: AuthVenueSummary[];
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  primaryVenue: AuthVenueSummary | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('bwc_token'));
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    const savedToken = localStorage.getItem('bwc_token');
    if (!savedToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/me');
      setUser(res.user);
    } catch {
      localStorage.removeItem('bwc_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshUser();
  }, []);

  const login = (newToken: string, newUser: AuthUser) => {
    localStorage.setItem('bwc_token', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    localStorage.removeItem('bwc_token');
    localStorage.removeItem('bwc_selected_venue_id');
    setToken(null);
    setUser(null);
  };

  const primaryVenue =
    user && user.role !== 'SUPER_ADMIN'
      ? user.ownedVenues?.[0] || user.staffVenues?.[0] || null
      : null;

  return (
    <AuthContext.Provider value={{ user, token, loading, primaryVenue, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
