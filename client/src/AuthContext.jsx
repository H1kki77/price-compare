// стан входу користувача, спільний для всіх сторінок
import { createContext, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [cartCount, setCartCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem('token')) { setLoading(false); return; }
    api.get('/auth/me')
      .then((res) => { setUser(res.data); return refreshCart(); })
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  async function refreshCart() {
    const res = await api.get('/cart');
    setCartCount(res.data.length);
  }

  function login(token, userData) {
    localStorage.setItem('token', token);
    setUser(userData);
    refreshCart();
  }

  function logout() {
    localStorage.removeItem('token');
    setUser(null);
    setCartCount(0);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout, cartCount, setCartCount, refreshCart }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
