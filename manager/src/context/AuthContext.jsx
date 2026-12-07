import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const TOKEN_KEY = 'cx_manager_auth_token';
const USER_KEY = 'cx_manager_auth_user';

const buildSessionUser = (backendUser, token) => ({
  id: backendUser.userId,
  userId: backendUser.userId,
  name: backendUser.name,
  email: backendUser.email,
  role: backendUser.role || 'manager',
  title: backendUser.title || 'Operations Manager',
  company: backendUser.company || 'Enterprise AI Corp',
  avatar: (backendUser.name || backendUser.email || 'MG').slice(0, 2).toUpperCase(),
  token
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const hydrateSession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!response.ok) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          setUser(null);
        } else {
          const json = await response.json();
          const backendUser = json?.data?.user;
          if (backendUser) {
            const session = buildSessionUser(backendUser, token);
            setUser(session);
            localStorage.setItem(USER_KEY, JSON.stringify(session));
          }
        }
      } catch (err) {
        console.warn('[Auth] Could not verify session with backend:', err.message);
      } finally {
        setLoading(false);
      }
    };

    hydrateSession();
  }, []);

  const login = async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    let response;
    try {
      response = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPass })
      });
    } catch {
      throw new Error('Cannot reach Backend Server (http://localhost:5000). Please run "npm run dev:server" or start-backend.bat.');
    }

    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json.success) {
      throw new Error(json.message || 'Invalid email or password.');
    }

    const { user: backendUser, token } = json.data || {};
    if (!backendUser || !token) {
      throw new Error('Authentication response missing user or token.');
    }

    const session = buildSessionUser(backendUser, token);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(session));
    setUser(session);
    return session;
  };

  const register = async ({ name, email, password, role = 'manager', company, title }) => {
    let response;
    try {
      response = await fetch(`${API_URL}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password: password.trim(),
          role,
          title: title || 'Operations Manager',
          company: company ? company.trim() : 'Enterprise AI Corp'
        })
      });
    } catch {
      throw new Error('Cannot reach Backend Server (http://localhost:5000). Please run "npm run dev:server" or start-backend.bat.');
    }

    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json.success) {
      throw new Error(json.message || 'Registration failed. Please try again.');
    }

    const { user: backendUser, token } = json.data || {};
    const session = buildSessionUser(backendUser, token);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(session));
    setUser(session);
    return session;
  };

  const updateProfile = async (updates) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) throw new Error('Not authenticated.');

    const response = await fetch(`${API_URL}/api/v1/auth/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(updates)
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json.success) {
      throw new Error(json.message || 'Failed to update profile.');
    }

    const session = buildSessionUser(json.data.user, token);
    localStorage.setItem(USER_KEY, JSON.stringify(session));
    setUser(session);
    return session;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        login,
        register,
        updateProfile,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
