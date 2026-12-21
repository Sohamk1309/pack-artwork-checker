// Who is signed in, available to every page through useAuth().
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, tokenStore, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  // Set when the server couldn't be reached at start-up (e.g. while the free host is waking up).
  const [bootError, setBootError] = useState('');

  const restore = useCallback(() => {
    if (!tokenStore.get()) return setLoading(false);
    setLoading(true);
    setBootError('');
    api.me()
      .then((r) => setUser(r.user))
      .catch((err) => {
        // Only a 401 means the session is really invalid. A network error, a cancelled request or a
        // 5xx (server still starting) must NOT sign the user out; we keep the token and offer a retry.
        if (err.status === 401) logout();
        else setBootError(err.message);
      })
      .finally(() => setLoading(false));
  }, [logout]);

  useEffect(() => {
    setUnauthorizedHandler(logout); // a 401 from any API call signs the user out
    restore();
  }, [logout, restore]);

  async function login(email, password) {
    const r = await api.login(email, password);
    tokenStore.set(r.token);
    setUser(r.user);
    return r.user;
  }

  return <AuthContext.Provider value={{ user, loading, bootError, retry: restore, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// Same rules as the server (server/src/services/workflow.js). The server always re-checks;
// these only decide which buttons to show.
export const STEPS = ['design_lead', 'brand_manager', 'regulatory', 'quality', 'print_vendor'];
export const ROLE_LABELS = {
  designer: 'Designer',
  design_lead: 'Design lead',
  brand_manager: 'Brand manager',
  regulatory: 'Regulatory',
  quality: 'Quality',
  print_vendor: 'Print vendor',
};
export const canUpload = (user) => ['designer', 'design_lead'].includes(user?.role);
