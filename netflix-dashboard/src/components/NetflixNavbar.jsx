import React, { useState } from 'react';
import { useNetflixSupport } from '../context/NetflixSupportContext';
import {
  Search,
  ChevronDown,
  Headphones,
  MessageSquare,
  PhoneCall,
  User,
  LogIn,
  UserPlus,
  LogOut,
  X
} from 'lucide-react';

export default function NetflixNavbar({
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery
}) {
  const {
    user,
    openSupportChat,
    openSupportCalling,
    openAuthModal,
    logoutUser
  } = useNetflixSupport();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isSupportMenuOpen, setIsSupportMenuOpen] = useState(false);

  const navLinks = [
    { id: 'Home', label: 'Home' },
    { id: 'Mobile', label: 'Mobile' },
    { id: 'JioFiber', label: 'JioFiber' },
    { id: 'Netflix OTT', label: 'Netflix OTT' },
    { id: 'My Tickets', label: 'My Tickets' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-[#090d1a]/95 backdrop-blur-md px-4 sm:px-8 py-3 flex items-center justify-between border-b border-blue-500/15 transition">
      {/* LEFT SECTION: MyJio Brand + Search + Nav Pills */}
      <div className="flex items-center gap-3 sm:gap-5">
        {/* MyJio App Logo */}
        <button
          onClick={() => setActiveTab('Home')}
          className="flex items-center gap-2 group focus:outline-none"
          title="MyJio Dashboard"
        >
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0f3cc9] to-[#1e56ff] flex items-center justify-center text-white font-black text-sm shadow-lg shadow-blue-600/30 group-hover:scale-105 transition">
            Jio
          </div>
          <div className="hidden sm:flex flex-col text-left leading-tight">
            <span className="font-extrabold text-sm text-white tracking-tight">MyJio</span>
            <span className="text-[10px] text-blue-400 font-semibold">True 5G &amp; OTT</span>
          </div>
        </button>

        {/* Search Icon & Input */}
        <div className="flex items-center">
          {isSearchOpen ? (
            <div className="flex items-center bg-slate-900 border border-blue-500/30 rounded-full px-3 py-1 text-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search plans, shows, help..."
                className="bg-transparent text-white placeholder-slate-500 outline-none w-32 sm:w-48 text-xs"
              />
              <button
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                className="text-slate-400 hover:text-white ml-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsSearchOpen(true)}
              className="p-1.5 text-slate-300 hover:text-white transition"
              title="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex items-center space-x-1 text-xs sm:text-sm font-medium">
          {navLinks.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`transition-all duration-200 px-3.5 py-1.5 rounded-full ${
                  isActive
                    ? 'bg-[#0f3cc9] text-white font-semibold shadow-md shadow-blue-600/30'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* RIGHT SECTION: Support Menu (Chat & Calling Method) + Auth / Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Support Dropdown Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setIsSupportMenuOpen(!isSupportMenuOpen);
              setIsProfileMenuOpen(false);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0f3cc9] to-blue-600 hover:from-blue-600 hover:to-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-600/30"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>JioCare Support</span>
            <ChevronDown className="w-3 h-3 text-blue-200" />
          </button>

          {/* Support Dropdown with Chat & Calling methods */}
          {isSupportMenuOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-[#0f1322] border border-blue-500/20 rounded-2xl shadow-2xl p-2.5 z-50 text-xs space-y-2">
              <div className="px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                JioCare Support Options
              </div>

              {/* Option 1: Chat Method */}
              <button
                onClick={() => {
                  setIsSupportMenuOpen(false);
                  openSupportChat();
                }}
                className="w-full text-left p-3 rounded-xl bg-slate-900 hover:bg-blue-950/50 border border-white/5 hover:border-blue-500/30 text-white flex items-start gap-3 transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span>Chat Support</span>
                    <span className="text-[9px] bg-blue-600 text-white px-1.5 py-0.2 rounded font-bold">24x7</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Choose language &amp; Quick Menu (saved to your User ID).
                  </div>
                </div>
              </button>

              {/* Option 2: Calling Method */}
              <button
                onClick={() => {
                  setIsSupportMenuOpen(false);
                  openSupportCalling();
                }}
                className="w-full text-left p-3 rounded-xl bg-slate-900 hover:bg-emerald-950/40 border border-white/5 hover:border-emerald-500/30 text-white flex items-start gap-3 transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span>Calling Method</span>
                    <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.2 rounded font-bold">LIVE</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Instant browser web-call, 198 toll-free &amp; callback.
                  </div>
                </div>
              </button>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400 px-1">
                <span>{user ? `ID: ${user.userId}` : 'Sign in required to save tickets'}</span>
                <button
                  onClick={() => {
                    setIsSupportMenuOpen(false);
                    openAuthModal(user ? 'profile' : 'login');
                  }}
                  className="text-blue-400 hover:underline font-semibold"
                >
                  {user ? 'Profile' : 'Sign In'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Auth / User Profile Controls */}
        {user ? (
          <div className="relative">
            <button
              onClick={() => {
                setIsProfileMenuOpen(!isProfileMenuOpen);
                setIsSupportMenuOpen(false);
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-100 border border-blue-500/30 text-xs transition"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="font-semibold truncate max-w-[100px]">{user.name}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isProfileMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-[#0f1322] border border-blue-500/20 rounded-xl shadow-2xl p-2.5 z-50 text-xs space-y-2">
                <div className="p-2.5 bg-slate-900 rounded-lg space-y-1">
                  <div className="font-bold text-white truncate">{user.name}</div>
                  <div className="text-[10px] text-slate-400">+91 {user.phone}</div>
                  <div className="text-[10px] font-mono text-emerald-400 truncate">
                    ID: {user.userId}
                  </div>
                </div>

                <button
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    openAuthModal('profile');
                  }}
                  className="w-full text-left p-2 rounded-lg hover:bg-slate-900 text-slate-300 hover:text-white flex items-center gap-2 transition"
                >
                  <User className="w-3.5 h-3.5 text-blue-400" />
                  <span>My Profile &amp; Account</span>
                </button>

                <button
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    logoutUser();
                  }}
                  className="w-full text-left p-2 rounded-lg hover:bg-red-950/40 text-red-400 flex items-center gap-2 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => openAuthModal('login')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 text-xs font-semibold transition"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-400" />
              <span>Sign In</span>
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
