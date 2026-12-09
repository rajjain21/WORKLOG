import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api, { registerAuthFailureHandler, setAccessToken } from '../services/api';
import AuthTransitionOverlay from '../components/common/AuthTransitionOverlay';

const AuthContext = createContext(null);

function shouldSkipMotion() {
  if (import.meta.env.MODE === 'test') return true;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [transitionState, setTransitionState] = useState(null);
  const queryClient = useQueryClient();

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    registerAuthFailureHandler(clearSession);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const res = await api.post('/auth/refresh');
        if (!active) return;
        setAccessToken(res.data.access_token);
        setUser(res.data.user);
      } catch {
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const loggedInUser = res.data.user;
    setAccessToken(res.data.access_token);

    if (shouldSkipMotion()) {
      setUser(loggedInUser);
      return loggedInUser;
    }

    // Cover screen with diagonal splash before switching route
    setTransitionState({
      mode: 'login',
      userName: loggedInUser.full_name,
      role: loggedInUser.role,
    });
    await wait(360);
    setUser(loggedInUser);
    setTimeout(() => {
      setTransitionState(null);
    }, 640);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    if (shouldSkipMotion()) {
      try {
        await api.post('/auth/logout');
      } finally {
        clearSession();
      }
      return;
    }

    setTransitionState({ mode: 'logout' });
    await wait(360);
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
    await wait(640);
    setTransitionState(null);
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data);
    return res.data;
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser }}>
      {children}
      <AuthTransitionOverlay transition={transitionState} />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
