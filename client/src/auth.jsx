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

  useEffect(() => {
    setUnauthorizedHandler(logout); // an expired token anywhere signs the user out
    if (!tokenStore.get()) return;
    api.me().then((r) => setUser(r.user)).catch(logout).finally(() => setLoading(false));
  }, [logout]);

  async function login(email, password) {
    const r = await api.login(email, password);
    tokenStore.set(r.token);
    setUser(r.user);
    return r.user;
  }

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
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
