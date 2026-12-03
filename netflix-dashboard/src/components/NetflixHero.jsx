import React, { useState } from 'react';
import ShowPosterArtwork from './ShowPosterArtwork';
import { NETFLIX_SHOWS } from '../data/netflixData';
import { useNetflixSupport } from '../context/NetflixSupportContext';
import {
  Play,
  Plus,
  Info,
  Check,
  Headphones,
  ChevronRight,
  Zap,
  Wifi,
  Smartphone,
  ShieldAlert,
  Router,
  Tag,
  PieChart,
  PhoneCall,
  LogIn,
  UserPlus,
  RefreshCw,
  Database,
  Clock,
  CheckCircle2,
  Ticket
} from 'lucide-react';

export default function NetflixHero({ activeTab, searchQuery, onSelectShow }) {
  const {
    user,
    openAuthModal,
    openSupportChat,
    openSupportCalling,
    handleSelectQuery,
    tickets,
    ticketsLoading,
    fetchUserTickets
  } = useNetflixSupport();

  const [selectedFeaturedId, setSelectedFeaturedId] = useState('black-mirror');
  const [myList, setMyList] = useState(['black-mirror', 'cobra-kai']);

  const onlyOnNetflix = NETFLIX_SHOWS.onlyOnNetflix;
  const moodBoosters = NETFLIX_SHOWS.moodBoosters;
  const trendingNow = NETFLIX_SHOWS.trendingNow;

  const currentFeatured =
    onlyOnNetflix.find((s) => s.id === selectedFeaturedId) || onlyOnNetflix[0];

  const toggleMyList = (showId) => {
    setMyList((prev) =>
      prev.includes(showId) ? prev.filter((id) => id !== showId) : [...prev, showId]
    );
  };

  const filterList = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.category && item.category.toLowerCase().includes(q)) ||
        (item.synopsis && item.synopsis.toLowerCase().includes(q))
    );
  };

  const filteredOnlyOnNetflix = filterList(onlyOnNetflix);
  const filteredMoodBoosters = filterList(moodBoosters);
  const filteredTrending = filterList(trendingNow);

  const launchQuickService = (queryId) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    openSupportChat();
    handleSelectQuery(queryId);
  };

  const quickServices = [
    { id: 'offers_recharges', label: 'Recharge', sub: '5G & OTT Plans', icon: Tag, color: 'bg-blue-600/20 text-blue-400 border-blue-500/20' },
    { id: 'plan_usage', label: 'Plan & Usage', sub: 'Data & Validity', icon: PieChart, color: 'bg-indigo-600/20 text-indigo-400 border-indigo-500/20' },
    { id: 'jio_true_5g', label: 'True 5G', sub: 'Speed & Readiness', icon: Zap, color: 'bg-emerald-600/20 text-emerald-400 border-emerald-500/20' },
    { id: 'network_coverage', label: 'Network', sub: 'Tower & Signal', icon: Wifi, color: 'bg-cyan-600/20 text-cyan-400 border-cyan-500/20' },
    { id: 'jio_sim_status', label: 'SIM Status', sub: 'KYC & eSIM', icon: Smartphone, color: 'bg-violet-600/20 text-violet-400 border-violet-500/20' },
    { id: 'sim_lost_puk', label: 'SIM Lost/PUK', sub: 'Block & PUK Code', icon: ShieldAlert, color: 'bg-red-600/20 text-red-400 border-red-500/20' },
    { id: 'jiofiber_support', label: 'JioFiber', sub: 'Router Diagnostics', icon: Router, color: 'bg-amber-600/20 text-amber-400 border-amber-500/20' },
  ];

  const showMyJioOverview = activeTab === 'Home' || activeTab === 'Mobile' || activeTab === 'JioFiber';
  const showNetflixSection = activeTab === 'Home' || activeTab === 'Netflix OTT';
  const showTicketsSection = activeTab === 'Home' || activeTab === 'My Tickets';

  return (
    <div className="w-full pb-20 space-y-8 select-none">
      {/* SECTION 1: MYJIO ACCOUNT & TELECOM DASHBOARD */}
      {showMyJioOverview && (
        <section className="px-4 sm:px-8 space-y-5">
          {user ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Primary MyJio Account & Usage Card */}
              <div className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-[#0f3cc9] via-[#0a2885] to-[#081749] p-5 sm:p-6 border border-blue-400/25 shadow-2xl flex flex-col justify-between space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[10px] font-bold uppercase tracking-wider">
                        {user.serviceType || 'Jio True 5G'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                        <Zap className="w-3 h-3" /> True 5G Active
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight pt-1">
                      Welcome, {user.name}
                    </h1>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-blue-100">
                      <span className="font-mono font-bold">+91 {user.phone}</span>
                      <span className="opacity-50">•</span>
                      <span className="font-mono text-[11px] bg-black/25 px-2 py-0.5 rounded border border-white/10">
                        User ID: {user.userId}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => launchQuickService('offers_recharges')}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#0f3cc9] font-bold text-xs shadow-lg transition"
                    >
                      Recharge Now
                    </button>
                    <button
                      onClick={openSupportChat}
                      className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs border border-white/20 transition flex items-center gap-1.5"
                    >
                      <Headphones className="w-3.5 h-3.5" /> JioCare
                    </button>
                  </div>
                </div>

                {/* Data Balance & Plan Telemetry */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-black/25 rounded-xl p-4 border border-white/10">
                  <div className="space-y-1.5">
                    <span className="text-[11px] text-blue-200">Daily Data Left</span>
                    <div className="text-lg font-black text-white">
                      {user.balance?.dailyRemaining || '1.68 GB / 2.0 GB'}
                    </div>
                    <div className="w-full bg-white/15 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-400 h-full w-[84%]" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-blue-200">Active Plan</span>
                    <div className="text-sm font-bold text-white leading-snug">
                      {user.plan || '₹349 Unlimited 5G Super Plan'}
                    </div>
                    <div className="text-[11px] text-emerald-300 font-medium">
                      {user.balance?.validityDays || '23 Days Validity Left'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-blue-200">Included OTT Bundle</span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white font-black text-[11px]">
                        NETFLIX
                      </span>
                      <span className="text-xs font-semibold text-white">Active</span>
                    </div>
                    <div className="text-[11px] text-blue-200">
                      JioTV+ &amp; JioCinema Included
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Card: JioFiber & Voice Care Quick Status */}
              <div className="rounded-2xl bg-[#0f1322] border border-blue-500/20 p-5 flex flex-col justify-between space-y-4 shadow-xl">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      JioFiber &amp; Security
                    </span>
                    <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      Online
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/90 border border-white/5 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Fiber ID:</span>
                      <span className="font-mono font-semibold text-white">{user.fiberId || 'JIO-FBR-884210'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Account No:</span>
                      <span className="font-mono text-slate-200">{user.accountNumber || `JIO-${user.phone}`}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">KYC Status:</span>
                      <span className="text-emerald-400 font-semibold">Verified</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => launchQuickService('jiofiber_support')}
                    className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-semibold text-white transition flex items-center justify-center gap-1.5"
                  >
                    <Router className="w-3.5 h-3.5 text-amber-400" /> Fiber Care
                  </button>
                  <button
                    onClick={openSupportCalling}
                    className="py-2 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition flex items-center justify-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Call 198
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Unauthenticated MyJio Welcome Card */
            <div className="rounded-2xl bg-gradient-to-r from-[#0f3cc9] via-[#0a2885] to-[#141414] p-6 sm:p-8 border border-blue-400/25 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold">
                  <Database className="w-3.5 h-3.5 text-emerald-300" />
                  Real-Time MongoDB Account &amp; Support Sync
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Welcome to MyJio &amp; Netflix OTT Hub
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
                  Sign in or register your Jio account to view live 5G usage, manage JioFiber, unlock Netflix OTT bundles, and log support tasks directly under your unique User ID.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  onClick={() => openAuthModal('login')}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-[#0f3cc9] font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg transition"
                >
                  <LogIn className="w-4 h-4" /> Sign In
                </button>
                <button
                  onClick={() => openAuthModal('register')}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg transition"
                >
                  <UserPlus className="w-4 h-4" /> Register New User
                </button>
              </div>
            </div>
          )}

          {/* MyJio Quick Actions Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {quickServices.map((svc) => {
              const Icon = svc.icon;
              return (
                <button
                  key={svc.id}
                  onClick={() => launchQuickService(svc.id)}
                  className="p-3 rounded-xl bg-[#0f1322] hover:bg-slate-900 border border-white/10 hover:border-blue-500/40 text-left transition flex flex-col justify-between gap-2 group"
                >
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${svc.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white group-hover:text-blue-300 transition truncate">
                      {svc.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{svc.sub}</div>
                  </div>
                </button>
              );
            })}

            <button
              onClick={openSupportCalling}
              className="p-3 rounded-xl bg-[#0f1322] hover:bg-slate-900 border border-white/10 hover:border-emerald-500/40 text-left transition flex flex-col justify-between gap-2 group"
            >
              <div className="w-8 h-8 rounded-lg border bg-emerald-600/20 text-emerald-400 border-emerald-500/20 flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white group-hover:text-emerald-300 transition truncate">
                  Voice Call
                </div>
                <div className="text-[10px] text-slate-400 truncate">Web Call &amp; 198</div>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* SECTION 2: MY SUPPORT TICKETS & TASKS (PERSISTED PER USER ID IN MONGODB) */}
      {showTicketsSection && user && (
        <section className="px-4 sm:px-8 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-blue-400" />
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                My Support Tasks &amp; Tickets
              </h2>
              <span className="text-[10px] font-mono bg-blue-600/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full">
                {user.userId}
              </span>
            </div>

            <button
              onClick={() => fetchUserTickets(user.userId)}
              disabled={ticketsLoading}
              className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ticketsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh from DB</span>
            </button>
          </div>

          {tickets.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[#0f1322] border border-white/10 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span>No support tasks logged yet for your User ID ({user.userId}). Start a Chat or Quick Menu query to log one in MongoDB.</span>
              <button
                onClick={openSupportChat}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition shrink-0"
              >
                Open JioCare Chat
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {tickets.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl bg-[#0f1322] border border-white/10 hover:border-blue-500/30 transition space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-blue-400">#{t.id}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {t.status || 'Open'}
                    </span>
                  </div>
                  <div className="font-semibold text-white truncate">{t.subject}</div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Channel: {t.channel || 'web'}</span>
                    <span>Priority: {t.priority || 'Medium'}</span>
                  </div>
                  {t.createdAt && (
                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(t.createdAt).toLocaleString()}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: INCLUDED NETFLIX OTT BUNDLE */}
      {showNetflixSection && (
        <>
          <section className="px-4 sm:px-8 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded bg-red-600 text-white font-black text-xs tracking-wider">
                  NETFLIX
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Only on Netflix (Included with Jio)
                </h2>
              </div>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent">
              {filteredOnlyOnNetflix.map((show) => {
                const isSelected = show.id === selectedFeaturedId;

                return (
                  <div
                    key={show.id}
                    onClick={() => setSelectedFeaturedId(show.id)}
                    className={`relative shrink-0 cursor-pointer transition-all duration-300 rounded-xl overflow-hidden group ${
                      isSelected
                        ? 'w-[280px] sm:w-[380px] h-[190px] sm:h-[230px] ring-2 ring-white shadow-2xl scale-[1.01]'
                        : 'w-[180px] sm:w-[220px] h-[190px] sm:h-[230px] ring-1 ring-white/10 hover:ring-white/40 opacity-80 hover:opacity-100 hover:scale-[1.02]'
                    }`}
                  >
                    <ShowPosterArtwork
                      style={show.posterStyle}
                      title={show.title}
                      className="w-full h-full"
                    />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end p-3">
                      <span className="text-xs font-semibold text-white drop-shadow">
                        {show.title}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {currentFeatured && (
              <div className="max-w-3xl space-y-2.5 pt-1">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-neutral-300 font-medium">
                  <span className="text-white font-semibold">{currentFeatured.category}</span>
                  <span className="text-neutral-500">•</span>
                  <span>{currentFeatured.year}</span>
                  <span className="text-neutral-500">•</span>
                  <span>{currentFeatured.seasons}</span>
                  <span className="text-neutral-500">•</span>
                  <span className="border border-neutral-600 px-1.5 py-0.2 rounded text-[11px] text-neutral-300">
                    {currentFeatured.rating}
                  </span>
                  {currentFeatured.award && (
                    <>
                      <span className="text-neutral-500">•</span>
                      <span className="text-amber-400 font-semibold text-xs flex items-center gap-1">
                        🏆 {currentFeatured.award}
                      </span>
                    </>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-2xl">
                  {currentFeatured.synopsis}
                </p>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => onSelectShow(currentFeatured)}
                    className="px-5 py-2 rounded-lg bg-white hover:bg-neutral-200 text-black font-bold text-xs sm:text-sm flex items-center gap-2 transition shadow-lg"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>Play</span>
                  </button>

                  <button
                    onClick={() => toggleMyList(currentFeatured.id)}
                    className="px-4 py-2 rounded-lg bg-neutral-800/90 hover:bg-neutral-700 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 border border-white/10 transition"
                  >
                    {myList.includes(currentFeatured.id) ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>In My List</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>My List</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onSelectShow(currentFeatured)}
                    className="p-2 rounded-lg bg-neutral-800/90 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-white/10 transition"
                    title="More Details"
                  >
                    <Info className="w-4 h-4" />
                  </button>

                  <button
                    onClick={openSupportChat}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-semibold transition ml-auto"
                  >
                    <Headphones className="w-3.5 h-3.5 text-blue-400" />
                    <span>Need Streaming Help?</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="px-4 sm:px-8 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Automatic Mood Boosters
              </h2>
              <span className="text-xs text-neutral-400 hover:text-white cursor-pointer flex items-center gap-1">
                Explore All <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
              {filteredMoodBoosters.map((show) => (
                <div
                  key={show.id}
                  onClick={() => onSelectShow(show)}
                  className="group cursor-pointer rounded-xl overflow-hidden bg-neutral-900 border border-white/10 hover:border-white/30 transition-all duration-300 hover:scale-[1.03] shadow-lg flex flex-col"
                >
                  <div
                    className={`h-28 sm:h-32 bg-gradient-to-br ${show.bgColor} flex items-center justify-center p-3 text-center relative overflow-hidden`}
                  >
                    <span className="text-sm sm:text-base font-extrabold text-white drop-shadow-md">
                      {show.title}
                    </span>
                    <span className="absolute bottom-2 right-2 text-[10px] bg-black/60 px-1.5 py-0.2 rounded text-neutral-300 font-mono">
                      {show.rating}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-1 bg-neutral-950 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="font-semibold text-xs text-white truncate">{show.title}</div>
                      <div className="text-[10px] text-neutral-400">{show.category} • {show.seasons}</div>
                    </div>
                    <div className="text-[10px] text-emerald-400 font-medium pt-1">
                      {show.matchRate}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="px-4 sm:px-8 space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Trending Now in India
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {filteredTrending.map((show) => (
                <div
                  key={show.id}
                  onClick={() => onSelectShow(show)}
                  className="group cursor-pointer p-3 rounded-xl bg-neutral-900/80 border border-white/10 hover:border-red-600/50 transition-all duration-300 hover:scale-[1.02] flex items-center gap-3"
                >
                  <span className="text-3xl sm:text-4xl font-black font-sans text-neutral-600 group-hover:text-red-500 transition">
                    #{show.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm text-white truncate">{show.title}</div>
                    <div className="text-[11px] text-neutral-400">{show.category} • {show.seasons}</div>
                    <div className="text-[10px] text-emerald-400 font-medium mt-1">{show.matchRate}</div>
                  </div>
                  <Play className="w-4 h-4 text-neutral-400 group-hover:text-white shrink-0 transition" />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
