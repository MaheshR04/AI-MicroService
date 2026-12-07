import React, { useState, useEffect } from 'react';
import { useNetflixSupport } from '../context/NetflixSupportContext';
import {
  X,
  User,
  Smartphone,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
  LogIn,
  UserPlus,
  LogOut,
  ShieldCheck,
  Database,
  Loader2
} from 'lucide-react';

export default function UserRegisterModal() {
  const {
    isRegisterOpen,
    setIsRegisterOpen,
    authMode,
    setAuthMode,
    user,
    authLoading,
    loginUser,
    registerUser,
    updateUserProfile,
    logoutUser
  } = useNetflixSupport();

  const [loginData, setLoginData] = useState({ identifier: '', password: '' });
  const [regData, setRegData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    serviceType: 'Jio True 5G (Prepaid)',
    plan: '₹349 Unlimited 5G Super Plan'
  });
  const [profileData, setProfileData] = useState({
    name: '',
    phone: '',
    serviceType: 'Jio True 5G (Prepaid)',
    plan: '₹349 Unlimited 5G Super Plan'
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setSuccessMsg('');
    if (user) {
      setProfileData({
        name: user.name || '',
        phone: user.phone || '',
        serviceType: user.serviceType || 'Jio True 5G (Prepaid)',
        plan: user.plan || '₹349 Unlimited 5G Super Plan'
      });
    }
  }, [isRegisterOpen, authMode, user]);

  if (!isRegisterOpen) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await loginUser(loginData);
      setSuccessMsg('Signed in successfully! Synced with MongoDB.');
      setTimeout(() => {
        setIsRegisterOpen(false);
      }, 800);
    } catch (err) {
      setErrorMsg(err.message || 'Login failed. Please check credentials.');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (regData.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    try {
      await registerUser(regData);
      setSuccessMsg('Account created & saved to MongoDB!');
      setTimeout(() => {
        setIsRegisterOpen(false);
      }, 900);
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed.');
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await updateUserProfile(profileData);
      setSuccessMsg('Profile updated in MongoDB!');
      setTimeout(() => {
        setIsRegisterOpen(false);
      }, 800);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update profile.');
    }
  };

  const activeView = user && authMode === 'profile' ? 'profile' : authMode === 'register' ? 'register' : 'login';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0f1322] border border-blue-500/20 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-[#0f3cc9] to-[#0a2885] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-white text-[#0f3cc9] flex items-center justify-center font-black text-sm shadow">
              Jio
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {activeView === 'profile'
                  ? 'MyJio Account Profile'
                  : activeView === 'register'
                  ? 'Create MyJio Account'
                  : 'Sign In to MyJio'}
              </h3>
              <p className="text-[11px] text-blue-100 flex items-center gap-1">
                <Database className="w-3 h-3" /> Real-time MongoDB Authentication
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsRegisterOpen(false)}
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs when not in profile view */}
        {(!user || activeView !== 'profile') && (
          <div className="flex bg-slate-900/80 p-1.5 gap-1.5 border-b border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`flex-1 py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition ${
                activeView === 'login'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`flex-1 py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition ${
                activeView === 'register'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Register New User
            </button>
          </div>
        )}

        {/* Alerts */}
        <div className="px-5 pt-4 space-y-2">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              {activeView === 'register' && errorMsg.toLowerCase().includes('already exists') && (
                <button
                  type="button"
                  onClick={() => {
                    setLoginData({ identifier: regData.email || regData.phone, password: '' });
                    setAuthMode('login');
                  }}
                  className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px] transition"
                >
                  Already Registered? Switch to Sign In →
                </button>
              )}
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* VIEW 1: LOGIN */}
        {activeView === 'login' && (
          <form onSubmit={handleLogin} className="p-5 space-y-3.5 text-xs">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Email Address or Jio Mobile Number</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={loginData.identifier}
                  onChange={(e) => setLoginData({ ...loginData, identifier: e.target.value })}
                  placeholder="e.g. mahesh@example.com or 9876543210"
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2.5 text-white outline-none pl-9 transition"
                />
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Password</label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={loginData.password}
                  onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                  placeholder="Enter your password"
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2.5 text-white outline-none pl-9 transition"
                />
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold transition shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2"
            >
              {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{authLoading ? 'Authenticating...' : 'Sign In to MyJio'}</span>
            </button>
          </form>
        )}

        {/* VIEW 2: REGISTER */}
        {activeView === 'register' && (
          <form onSubmit={handleRegister} className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Full Name</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={regData.name}
                  onChange={(e) => setRegData({ ...regData, name: e.target.value })}
                  placeholder="e.g. Mahesh Rathod"
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none pl-9"
                />
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Jio Mobile Number</label>
                <div className="relative">
                  <input
                    type="tel"
                    required
                    pattern="[0-9]{10}"
                    title="Enter 10-digit mobile number"
                    value={regData.phone}
                    onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
                    placeholder="9876543210"
                    className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none pl-9 font-mono"
                  />
                  <Smartphone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Email Address</label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={regData.email}
                    onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                    placeholder="user@example.com"
                    className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none pl-9"
                  />
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Create Password (min 6 chars)</label>
              <div className="relative">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regData.password}
                  onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none pl-9"
                />
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Service Type</label>
                <select
                  value={regData.serviceType}
                  onChange={(e) => setRegData({ ...regData, serviceType: e.target.value })}
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="Jio True 5G (Prepaid)">Jio True 5G (Prepaid)</option>
                  <option value="Jio Postpaid Plus">Jio Postpaid Plus</option>
                  <option value="JioFiber 300 Mbps Unlimited">JioFiber 300 Mbps</option>
                  <option value="JioAirFiber Wireless 5G">JioAirFiber 5G</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Active Plan</label>
                <select
                  value={regData.plan}
                  onChange={(e) => setRegData({ ...regData, plan: e.target.value })}
                  className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="₹349 Unlimited 5G Super Plan">₹349 Unlimited 5G</option>
                  <option value="₹899 Quarterly + Netflix Mobile">₹899 + Netflix</option>
                  <option value="₹1499 JioFiber + Netflix Basic">₹1499 Fiber + Netflix</option>
                  <option value="₹3599 Annual True 5G Pack">₹3599 Annual 5G</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold transition shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 mt-2"
            >
              {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>{authLoading ? 'Creating Account...' : 'Register & Generate Unique User ID'}</span>
            </button>
          </form>
        )}

        {/* VIEW 3: PROFILE */}
        {activeView === 'profile' && user && (
          <form onSubmit={handleProfileSave} className="p-5 space-y-3.5 text-xs">
            <div className="p-3 bg-slate-900 rounded-xl border border-blue-500/20 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Unique User ID:</span>
                <span className="font-mono font-bold text-emerald-400">{user.userId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Account Number:</span>
                <span className="font-mono text-white">{user.accountNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Email:</span>
                <span className="text-slate-200">{user.email}</span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Full Name</label>
              <input
                type="text"
                required
                value={profileData.name}
                onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Jio Mobile Number</label>
              <input
                type="tel"
                required
                value={profileData.phone}
                onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Service Connection</label>
              <select
                value={profileData.serviceType}
                onChange={(e) => setProfileData({ ...profileData, serviceType: e.target.value })}
                className="w-full bg-slate-900 border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-white outline-none"
              >
                <option value="Jio True 5G (Prepaid)">Jio True 5G (Prepaid)</option>
                <option value="Jio Postpaid Plus">Jio Postpaid Plus</option>
                <option value="JioFiber 300 Mbps Unlimited">JioFiber 300 Mbps Unlimited</option>
                <option value="JioAirFiber Wireless 5G">JioAirFiber Wireless 5G</option>
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={authLoading}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition flex items-center justify-center gap-1.5"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Save to DB</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  logoutUser();
                  setIsRegisterOpen(false);
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 font-bold transition flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
