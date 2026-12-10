import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { generateSmartJioReply } from '../services/jioAiEngine';

const NetflixSupportContext = createContext(null);

const API_BASE = '/api/v1';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', flag: '🇬🇧' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳' },
  { code: 'mr', name: 'Marathi', native: 'मराठी', flag: '🇮🇳' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', flag: '🇮🇳' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', flag: '🇮🇳' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', flag: '🇮🇳' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', flag: '🇮🇳' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', flag: '🇮🇳' },
];

export const QUICK_MENU_ITEMS = [
  { id: 'offers_recharges', label: 'Offers & Recharges', icon: 'Tag', desc: 'Trending plans, cashback & OTT packs' },
  { id: 'plan_usage', label: 'My Plan & Usage', icon: 'PieChart', desc: 'Check 5G data balance & validity' },
  { id: 'jio_true_5g', label: 'Jio True 5G', icon: 'Zap', desc: 'Check 5G readiness & Welcome Offer' },
  { id: 'network_coverage', label: 'Network & Coverage', icon: 'Wifi', desc: 'Local tower health & signal check' },
  { id: 'jio_sim_status', label: 'Jio SIM Status', icon: 'Smartphone', desc: 'KYC status, active services & VoNR' },
  { id: 'sim_lost_puk', label: 'SIM Lost/PUK', icon: 'ShieldAlert', desc: 'Instant PUK code & emergency suspend' },
  { id: 'jiofiber_support', label: 'JioFiber Support', icon: 'Router', desc: 'Home broadband router diagnostics' },
  { id: 'more_options', label: 'More Options', icon: 'MoreHorizontal', desc: 'International roaming, eSIM & Porting' },
  { id: 'change_language', label: 'Change Chat Language', icon: 'Globe', desc: 'Switch conversation language' },
];

export function NetflixSupportProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('myjio_auth_token') || null);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('myjio_auth_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(false);

  // UI Modals
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isCallingOpen, setIsCallingOpen] = useState(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'profile'
  const [selectedShow, setSelectedShow] = useState(null);

  // Selected language for chat (null forces the user to select language first)
  const [chatLanguage, setChatLanguage] = useState(() => {
    return localStorage.getItem('jio_chat_lang') || null;
  });

  // Active query menu selection
  const [activeQuery, setActiveQuery] = useState(null);

  // Chat message thread
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [sessionTicketId, setSessionTicketId] = useState(null);
  const [selectedAnalysis, setSelectedAnalysis] = useState(null);
  const [isAnalysisModalOpen, setIsAnalysisModalOpen] = useState(false);
  const chatLanguageRef = useRef(chatLanguage);
  const seenAgentKeysRef = useRef(new Set());

  useEffect(() => {
    chatLanguageRef.current = chatLanguage;
  }, [chatLanguage]);

  const openAnalysisModal = (analysis) => {
    if (!analysis) return;
    setSelectedAnalysis(analysis);
    setIsAnalysisModalOpen(true);
  };

  // Persist token & user
  useEffect(() => {
    if (token) {
      localStorage.setItem('myjio_auth_token', token);
    } else {
      localStorage.removeItem('myjio_auth_token');
    }
  }, [token]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('myjio_auth_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('myjio_auth_user');
    }
  }, [user]);

  useEffect(() => {
    if (chatLanguage) {
      localStorage.setItem('jio_chat_lang', chatLanguage);
    }
  }, [chatLanguage]);

  // Fetch user's own persisted support tickets from MongoDB
  const fetchUserTickets = useCallback(async (targetUserId) => {
    const uid = targetUserId || user?.userId;
    if (!uid) {
      setTickets([]);
      return;
    }
    setTicketsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/tickets?userId=${encodeURIComponent(uid)}`);
      const data = await res.json();
      if (data?.success && Array.isArray(data.data)) {
        setTickets(data.data);
        const primary = data.data[0];
        if (primary) {
          setSessionTicketId(primary.id);
          if (Array.isArray(primary.messages) && primary.messages.length > 0) {
            const getAgentKey = (m) => `${primary.id}:${m.time || ''}:${m.text}`;
            setMessages((prev) => {
              const isSelectingLanguage =
                !chatLanguageRef.current || prev.some((p) => p.type === 'language_prompt');

              if (isSelectingLanguage) {
                primary.messages.forEach((m) => {
                  if (m.sender === 'agent') {
                    seenAgentKeysRef.current.add(getAgentKey(m));
                  }
                });
                return prev;
              }

              if (prev.length === 0) {
                return primary.messages.map((m, idx) => {
                  if (m.sender === 'agent') {
                    seenAgentKeysRef.current.add(getAgentKey(m));
                  }
                  return {
                    id: `msg_db_${primary.id}_${idx}`,
                    sender: m.sender === 'customer' ? 'user' : 'ai',
                    isHumanAgent: m.sender === 'agent',
                    agentName: m.sender === 'agent' ? (m.name || 'Support Agent') : undefined,
                    type: m.sender === 'customer' ? 'text' : 'text_reply',
                    text: m.text,
                    intent: m.intent || (m.sender === 'agent' ? 'Human Support Reply' : undefined),
                    ticketId: primary.id,
                    time: m.time || ''
                  };
                });
              }

              // Live-sync only genuinely new Human Support Agent replies from MongoDB
              const existingTexts = new Set(prev.map((p) => `${p.isHumanAgent ? 'agent' : p.sender}:${p.text}`));
              const newAgentMsgs = primary.messages
                .filter((m) => {
                  if (m.sender !== 'agent') return false;
                  const key = getAgentKey(m);
                  if (seenAgentKeysRef.current.has(key) || existingTexts.has(`agent:${m.text}`)) {
                    seenAgentKeysRef.current.add(key);
                    return false;
                  }
                  seenAgentKeysRef.current.add(key);
                  return true;
                })
                .map((m, idx) => ({
                  id: `msg_agent_live_${Date.now()}_${idx}`,
                  sender: 'ai',
                  isHumanAgent: true,
                  agentName: m.name || 'Human Support Specialist',
                  type: 'text_reply',
                  text: m.text,
                  intent: 'Live Human Agent Reply',
                  model: `${m.name || 'Support Specialist'} (Human)`,
                  ticketId: primary.id,
                  time: m.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                }));

              return newAgentMsgs.length > 0 ? [...prev, ...newAgentMsgs] : prev;
            });
          }
        }
      }
    } catch (err) {
      console.warn('Failed to fetch user tickets:', err);
    } finally {
      setTicketsLoading(false);
    }
  }, [user?.userId]);

  // Hydrate authenticated user from MongoDB on mount
  useEffect(() => {
    const hydrateSession = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          // Token invalid or expired
          setToken(null);
          setUser(null);
          return;
        }
        const data = await res.json();
        if (data?.data?.user) {
          setUser(data.data.user);
          fetchUserTickets(data.data.user.userId);
        }
      } catch (err) {
        console.warn('Session hydration skipped:', err);
      }
    };
    hydrateSession();
  }, [token, fetchUserTickets]);

  // Live polling for human support agent replies (every 3s while chat open, 10s otherwise)
  useEffect(() => {
    if (!user?.userId) return;
    const intervalMs = isChatOpen ? 3000 : 10000;
    const timer = setInterval(() => {
      fetchUserTickets(user.userId);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [user?.userId, isChatOpen, fetchUserTickets]);

  // Real Register API -> MongoDB
  const registerUser = async (formData) => {
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          role: 'customer'
        })
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error('Backend server (port 5000) returned an invalid response. Ensure `npm run dev:server` is running.');
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Registration failed');
      }
      const { user: newUser, token: newToken } = data.data;
      setToken(newToken);
      setUser(newUser);
      setMessages([]);
      await fetchUserTickets(newUser.userId);
      return { success: true, user: newUser };
    } finally {
      setAuthLoading(false);
    }
  };

  // Real Login API -> MongoDB
  const loginUser = async (credentials) => {
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials)
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error('Backend server (port 5000) returned an invalid response. Ensure `npm run dev:server` is running.');
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Login failed');
      }
      const { user: loggedUser, token: newToken } = data.data;
      setToken(newToken);
      setUser(loggedUser);
      setMessages([]);
      await fetchUserTickets(loggedUser.userId);
      return { success: true, user: loggedUser };
    } finally {
      setAuthLoading(false);
    }
  };

  // Real Profile Update API -> MongoDB
  const updateUserProfile = async (updates) => {
    if (!token) throw new Error('Please sign in first.');
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Profile update failed');
      }
      setUser(data.data.user);
      return { success: true, user: data.data.user };
    } finally {
      setAuthLoading(false);
    }
  };

  const logoutUser = () => {
    setToken(null);
    setUser(null);
    setTickets([]);
    setMessages([]);
    setSessionTicketId(null);
    setIsChatOpen(false);
    setIsCallingOpen(false);
  };

  // Require login before opening support channels
  const openSupportChat = () => {
    if (!user) {
      setAuthMode('login');
      setIsRegisterOpen(true);
      return;
    }
    setIsChatOpen(true);
  };

  const openSupportCalling = () => {
    if (!user) {
      setAuthMode('login');
      setIsRegisterOpen(true);
      return;
    }
    setIsCallingOpen(true);
  };

  const openAuthModal = (mode = 'login') => {
    setAuthMode(mode);
    setIsRegisterOpen(true);
  };

  // When chat opens: if no language is selected, initialize with language prompt!
  useEffect(() => {
    if (isChatOpen && user && messages.length === 0) {
      if (!chatLanguage) {
        initLanguagePrompt();
      } else {
        initQuickMenu(chatLanguage);
      }
    }
  }, [isChatOpen, user]);

  /**
   * Step 1: Prompt user to choose language
   */
  const initLanguagePrompt = () => {
    const primary = tickets[0];
    if (primary && Array.isArray(primary.messages)) {
      primary.messages.forEach((m) => {
        if (m.sender === 'agent') {
          seenAgentKeysRef.current.add(`${primary.id}:${m.time || ''}:${m.text}`);
        }
      });
    }
    setMessages([
      {
        id: 'msg_welcome_lang',
        sender: 'system',
        type: 'language_prompt',
        text: `Welcome to **JioCare Support**, ${user?.name || 'Customer'}! 👋\n\nPlease select your preferred language to continue / जारी रखने के लिए कृपया अपनी पसंदीदा भाषा चुनें:`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  /**
   * Handle Language Selection
   */
  const handleSelectLanguage = (langCode) => {
    setChatLanguage(langCode);
    const selectedObj = SUPPORTED_LANGUAGES.find(l => l.code === langCode) || SUPPORTED_LANGUAGES[0];

    const userMsg = {
      id: `msg_user_lang_${Date.now()}`,
      sender: 'user',
      text: `Selected Language: ${selectedObj.native} (${selectedObj.name}) ${selectedObj.flag}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);

    setIsTyping(true);
    setTimeout(() => {
      initQuickMenu(langCode);
      setIsTyping(false);
    }, 350);
  };

  /**
   * Step 2: Show Quick Menu
   */
  const initQuickMenu = (langCode) => {
    const greetings = {
      en: `Great! Continuing in **English**. How can we help you today with your MyJio & Netflix OTT services?\n\nPlease choose an option from the **Quick Menu** below:`,
      hi: `बहुत बढ़िया! **हिन्दी** में जारी रख रहे हैं। आज हम आपकी क्या सहायता कर सकते हैं?\n\nकृपया नीचे दिए गए **Quick Menu** में से विकल्प चुनें:`,
      mr: `उत्तम! **मराठी** मध्ये सुरू ठेवत आहोत. आज आम्ही तुम्हाला कशी मदत करू शकतो?\n\nकृपया खालील **Quick Menu** मधून एक पर्याय निवडा:`,
      gu: `સરસ! **ગુજરાતી**માં ચાલુ રાખી રહ્યા છીએ. આજે અમે તમને કેવી રીતે મદદ કરી શકીએ?\n\nકૃપા કરીને નીચેના **Quick Menu**માંથી વિકલ્પ પસંદ કરો:`,
      ta: `அருமை! **தமிழ்** மொழியில் தொடர்கிறது. இன்று நாங்கள் உங்களுக்கு எவ்வாறு உதவலாம்?\n\nதயவுசெய்து கீழே உள்ள **Quick Menu** இலிருந்து தேர்ந்தெடுக்கவும்:`,
      bn: `চমৎকার! **বাংলায়** চালিয়ে যাচ্ছি। আজ আমরা আপনাকে কীভাবে সাহায্য করতে পারি?\n\nদয়া করে নীচের **Quick Menu** থেকে একটি বিকল্প বেছে নিন:`,
      te: `చాలా బాగుంది! **తెలుగు**లో కొనసాగిస్తున్నాము. ఈరోజు మేము మీకు ఎలా సహాయపడగలము?\n\nదయచేసి క్రింది **Quick Menu** నుండి ఎంపిక చేసుకోండి:`,
      kn: `ಉತ್ತಮ! **ಕನ್ನಡ**ದಲ್ಲಿ ಮುಂದುವರಿಯುತ್ತಿದ್ದೇವೆ. ಇಂದು ನಾವು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?\n\nದಯವಿಟ್ಟು ಕೆಳಗಿನ **Quick Menu** ನಿಂದ ಆಯ್ಕೆಮಾಡಿ:`
    };

    const text = greetings[langCode] || greetings.en;

    const quickMenuMsg = {
      id: `msg_quick_menu_${Date.now()}`,
      sender: 'system',
      type: 'quick_menu',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      items: QUICK_MENU_ITEMS
    };

    setMessages(prev => [...prev, quickMenuMsg]);
  };

  /**
   * Create and Dispatch Support Ticket/Task to Backend Server (MongoDB) with unique userId
   */
  const createSupportTicket = async (
    subject,
    priority = 'Medium',
    details = '',
    extra = {}
  ) => {
    if (!user?.userId) {
      setAuthMode('login');
      setIsRegisterOpen(true);
      return { success: false, error: 'Authentication required' };
    }

    const safeSubject = subject && subject.length >= 5
      ? subject
      : `Support Request: ${subject || 'General Query'}`;

    const payload = {
      userId: user.userId,
      customer: user.name,
      phone: user.phone || '',
      email: user.email || '',
      subject: safeSubject,
      priority: priority || 'Medium',
      category: extra.category || 'JioCare Support',
      queryId: extra.queryId || null,
      channel: extra.channel || 'chat',
      language: chatLanguage || 'en',
      action: extra.action || 'Ticket Created',
      messages: extra.messages || undefined,
      description: `User ID: ${user.userId} | Mobile: ${user.phone} | Plan: ${user.plan} | Details: ${details || 'Initiated via MyJio Support Hub'}`,
      status: 'Open'
    };

    try {
      const res = await fetch(`${API_BASE}/tickets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save support task');
      }
      const newTicket = data.data;
      setTickets(prev => {
        const filtered = prev.filter(t => t.id !== newTicket.id && t.userId !== newTicket.userId);
        return [newTicket, ...filtered];
      });
      return { success: true, ticket: newTicket };
    } catch (err) {
      console.error('Backend ticket dispatch error:', err);
      return { success: false, error: err.message };
    }
  };

  /**
   * Trigger a Quick Menu Query & log it to MongoDB under user's unique userId
   */
  const handleSelectQuery = async (queryId) => {
    setActiveQuery(queryId);

    const item = QUICK_MENU_ITEMS.find(q => q.id === queryId);
    const itemLabel = item ? item.label : queryId;

    if (queryId === 'change_language') {
      const userMsg = {
        id: `msg_user_${Date.now()}`,
        sender: 'user',
        text: `🌐 ${itemLabel}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, userMsg]);
      setChatLanguage(null);
      setTimeout(() => {
        initLanguagePrompt();
      }, 300);
      return;
    }

    const userMsg = {
      id: `msg_user_${Date.now()}`,
      sender: 'user',
      text: itemLabel,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages(prev => [...prev, userMsg]);

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    // Persist this support task in MongoDB under user's unified conversation
    createSupportTicket(
      `Quick Menu: ${itemLabel}`,
      queryId === 'sim_lost_puk' ? 'High' : 'Low',
      `User selected Quick Menu option "${itemLabel}"`,
      {
        category: itemLabel,
        queryId,
        channel: 'quick_menu',
        action: `Quick Menu: ${itemLabel}`,
        messages: [
          { sender: 'customer', name: user?.name || 'Customer', text: `Selected Quick Menu: ${itemLabel}`, time: nowTime },
          { sender: 'system', name: 'JioCare AI', text: `Displayed interactive ${itemLabel} diagnostic & telemetry card.`, time: nowTime }
        ]
      }
    );

    setIsTyping(true);
    setTimeout(() => {
      const responseMsg = {
        id: `msg_query_res_${Date.now()}`,
        sender: 'ai',
        type: 'query_result',
        queryId: queryId,
        queryTitle: itemLabel,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, responseMsg]);
      setIsTyping(false);
    }, 450);
  };

  /**
   * Send custom user message -> smart AI analysis + reply -> persist full conversation to MongoDB
   */
  const sendMessage = async (text) => {
    if (!text.trim()) return;
    const trimmed = text.trim();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userMsg = {
      id: `msg_user_${Date.now()}`,
      sender: 'user',
      text: trimmed,
      time: nowTime
    };

    setMessages(prev => [...prev, userMsg]);
    setIsTyping(true);

    // 1. Generate smart, intent-aware AI reply with multi-turn history
    const aiResult = await generateSmartJioReply({
      message: trimmed,
      user,
      language: chatLanguage || 'en',
      conversationId: sessionTicketId ? `conv_${sessionTicketId}` : `conv_${user?.userId || 'guest'}`,
      history: messages
    });

    const aiMsgTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const conversationEntries = [
      { sender: 'customer', name: user?.name || 'Customer', text: trimmed, time: nowTime },
      { sender: 'system', name: 'JioCare AI', text: aiResult.reply, intent: aiResult.intent, time: aiMsgTime }
    ];

    // 2. Append to user's single unified ticket in MongoDB (server merges by userId)
    const ticketRes = await createSupportTicket(
      `${aiResult.category}: ${trimmed.slice(0, 60)}`,
      aiResult.priority || 'Medium',
      trimmed,
      {
        category: aiResult.category,
        queryId: aiResult.suggestedQueryId,
        channel: 'chat',
        action: `AI Responded: ${aiResult.intent}`,
        messages: conversationEntries
      }
    );
    const activeTicketId = ticketRes?.ticket?.id || sessionTicketId;
    if (activeTicketId && activeTicketId !== sessionTicketId) {
      setSessionTicketId(activeTicketId);
    }

    const aiReply = {
      id: `msg_ai_${Date.now()}`,
      sender: 'ai',
      type: 'text_reply',
      text: aiResult.reply,
      intent: aiResult.intent,
      model: aiResult.model || 'JioCare Semantic AI Engine',
      latencyMs: aiResult.latencyMs || 24,
      queryAnalysis: aiResult.queryAnalysis,
      suggestedQueryId: aiResult.suggestedQueryId,
      ticketId: activeTicketId,
      time: aiMsgTime,
      showMenuAction: true
    };
    setMessages(prev => [...prev, aiReply]);
    setIsTyping(false);
  };

  /**
   * Human-in-the-Loop Escalation -> marks user's ticket as Escalated / Urgent in MongoDB
   */
  const escalateToHumanAgent = async (reason = 'Customer requested live human specialist') => {
    if (!user?.userId) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const escalationMsg = {
      sender: 'customer',
      name: user.name || 'Customer',
      text: `Requested Human Support Specialist: ${reason}`,
      time: nowTime
    };
    const res = await createSupportTicket(
      `Human Specialist Escalation: ${user.name}`,
      'Urgent',
      reason,
      {
        category: 'Human Escalation',
        channel: 'chat',
        action: 'Escalated to Human Support Specialist',
        messages: [escalationMsg]
      }
    );
    const tId = res?.ticket?.id || sessionTicketId;
    if (tId) {
      await fetch(`${API_BASE}/tickets/${encodeURIComponent(tId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Escalated',
          priority: 'Urgent',
          action: 'Escalated to Human Support Specialist'
        })
      }).catch(() => {});
    }
    setMessages((prev) => [
      ...prev,
      {
        id: `msg_esc_${Date.now()}`,
        sender: 'ai',
        type: 'text_reply',
        text: `Your conversation and ticket **#${tId || 'CX'}** have been **escalated to a live Human Support Specialist**.\n\nOur frontline team on the Support Desk now sees your complete chat history and will assist you right away.`,
        intent: 'Human-in-the-Loop Escalation',
        model: 'JioCare Escalation Router',
        latencyMs: 15,
        ticketId: tId,
        time: nowTime,
        showMenuAction: true
      }
    ]);
  };

  return (
    <NetflixSupportContext.Provider
      value={{
        token,
        user,
        setUser,
        authLoading,
        registerUser,
        loginUser,
        updateUserProfile,
        logoutUser,
        isChatOpen,
        setIsChatOpen,
        openSupportChat,
        isCallingOpen,
        setIsCallingOpen,
        openSupportCalling,
        isRegisterOpen,
        setIsRegisterOpen,
        authMode,
        setAuthMode,
        openAuthModal,
        selectedShow,
        setSelectedShow,
        chatLanguage,
        setChatLanguage,
        handleSelectLanguage,
        activeQuery,
        handleSelectQuery,
        messages,
        setMessages,
        isTyping,
        sendMessage,
        createSupportTicket,
        tickets,
        ticketsLoading,
        fetchUserTickets,
        initQuickMenu,
        initLanguagePrompt,
        selectedAnalysis,
        isAnalysisModalOpen,
        setIsAnalysisModalOpen,
        openAnalysisModal,
        escalateToHumanAgent
      }}
    >
      {children}
    </NetflixSupportContext.Provider>
  );
}

export function useNetflixSupport() {
  const context = useContext(NetflixSupportContext);
  if (!context) {
    throw new Error('useNetflixSupport must be used within a NetflixSupportProvider');
  }
  return context;
}
