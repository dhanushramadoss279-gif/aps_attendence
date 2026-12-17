import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      navigate('/login', { replace: true });
    });
    (async () => {
      try {
        const { data } = await api.get('/auth/setup-status');
        setSetupRequired(data.setupRequired);
      } catch {
        /* API offline – the login page will show the error */
      }
      await refresh();
      setLoading(false);
    })();
  }, [navigate, refresh]);

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password });
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      navigate('/login', { replace: true });
    }
  };

  const value = useMemo(
    () => ({ user, setUser, loading, login, logout, refresh, setupRequired, setSetupRequired }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, loading, setupRequired]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
