import React, { useState, useRef, useEffect } from 'react';
import { useNetflixSupport, SUPPORTED_LANGUAGES } from '../context/NetflixSupportContext';
import QueryResultCard from './QueryResultCard';
import {
  X,
  Send,
  Globe,
  Tag,
  PieChart,
  Zap,
  Wifi,
  Smartphone,
  ShieldAlert,
  Router,
  MoreHorizontal,
  Bot,
  Sparkles,
  Phone,
  ChevronRight,
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  Volume2,
  Copy,
  Check,
  ArrowUpRight,
  BrainCircuit
} from 'lucide-react';

const ICON_MAP = {
  Tag: Tag,
  PieChart: PieChart,
  Zap: Zap,
  Wifi: Wifi,
  Smartphone: Smartphone,
  ShieldAlert: ShieldAlert,
  Router: Router,
  MoreHorizontal: MoreHorizontal,
  Globe: Globe,
};

const VOICE_LOCALE_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  ta: 'ta-IN',
  bn: 'bn-IN',
  te: 'te-IN',
  kn: 'kn-IN'
};

const formatMessageText = (text) => {
  if (!text) return null;
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-bold text-white">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx} className="px-1.5 py-0.5 rounded bg-black/50 text-cyan-300 font-mono text-[11px]">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx} className="italic text-neutral-300">{part.slice(1, -1)}</em>;
    }
    return part;
  });
};

export default function SupportChatDrawer() {
  const {
    isChatOpen,
    setIsChatOpen,
    setIsCallingOpen,
    user,
    messages,
    isTyping,
    sendMessage,
    chatLanguage,
    handleSelectLanguage,
    handleSelectQuery,
    initQuickMenu,
    selectedAnalysis,
    isAnalysisModalOpen,
    setIsAnalysisModalOpen,
    openAnalysisModal,
    escalateToHumanAgent
  } = useNetflixSupport();

  const [inputVal, setInputVal] = useState('');
  const [isMaximized, setIsMaximized] = useState(true);
  const [copiedId, setCopiedId] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const audioRef = useRef(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (isChatOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping, isChatOpen]);

  if (!isChatOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    sendMessage(inputVal);
    setInputVal('');
  };

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const stopActiveSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const handleSpeak = async (id, text) => {
    const wasSame = speakingId === id;
    stopActiveSpeech();
    if (wasSame) {
      setSpeakingId(null);
      return;
    }

    const langCode = chatLanguage || 'en';
    const cleanText = String(text)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/[*_`#>|•→]/g, ' ')
      .replace(/₹\s*/g, langCode === 'kn' ? 'ರೂಪಾಯಿ ' : 'rupees ')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return;

    setSpeakingId(id);

    // 1. Primary: Server-side native-language MP3 TTS (works in Brave, Chrome, Edge even without OS language packs)
    try {
      const res = await fetch('/api/v1/chat/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, lang: langCode })
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            URL.revokeObjectURL(url);
            setSpeakingId(null);
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            setSpeakingId(null);
          };
          await audio.play();
          return;
        }
      }
    } catch (err) {
      console.warn('Backend TTS unavailable, falling back to browser speechSynthesis:', err);
    }

    // 2. Fallback: Browser speechSynthesis
    if ('speechSynthesis' in window) {
      const targetLocale = VOICE_LOCALE_MAP[langCode] || 'en-IN';
      setTimeout(() => {
        window.speechSynthesis.resume();
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = targetLocale;
        const voices = window.speechSynthesis.getVoices();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langCode.toLowerCase()));
        if (matchedVoice) utter.voice = matchedVoice;
        utter.onend = () => setSpeakingId(null);
        utter.onerror = () => setSpeakingId(null);
        window.speechSynthesis.speak(utter);
      }, 60);
    } else {
      setSpeakingId(null);
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = VOICE_LOCALE_MAP[chatLanguage || 'en'] || 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputVal((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const currentLangObj = SUPPORTED_LANGUAGES.find(l => l.code === chatLanguage);

  return (
    <div
      className={
        isMaximized
          ? 'fixed inset-0 z-50 bg-neutral-950 flex flex-col w-screen h-screen overflow-hidden'
          : 'fixed bottom-4 right-4 left-4 sm:left-auto sm:right-6 sm:w-[440px] z-50'
      }
    >
      <div
        className={`flex flex-col shadow-2xl bg-neutral-950 overflow-hidden transition-all duration-200 ${
          isMaximized
            ? 'w-full h-full rounded-none border-0'
            : 'w-full h-[580px] max-h-[calc(100vh-5.5rem)] rounded-2xl border border-white/15'
        }`}
      >
        {/* Top Header */}
        <div className="p-3.5 bg-gradient-to-r from-neutral-900 via-neutral-900 to-neutral-950 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-700 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
              <Bot className="w-5 h-5" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-neutral-950" />
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-white tracking-wide">Jio Care Assistant</h3>
              <span className="text-[10px] bg-red-600/80 text-white font-bold px-1.5 py-0.2 rounded uppercase">
                Netflix
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <span className="text-emerald-400 font-medium">Online</span>
              <span>•</span>
              <span>+91 {user?.phone || 'Guest'}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          {/* Quick Call Switch */}
          <button
            onClick={() => {
              setIsChatOpen(false);
              setIsCallingOpen(true);
            }}
            title="Switch to Calling Method"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition"
          >
            <Phone className="w-4 h-4 text-emerald-400" />
          </button>

          {/* Language Switcher Badge */}
          <button
            onClick={() => {
              handleSelectQuery('change_language');
            }}
            title="Change Chat Language"
            className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 transition"
          >
            <Globe className="w-3.5 h-3.5 text-blue-400" />
            <span>{currentLangObj ? currentLangObj.native : 'Lang'}</span>
          </button>

          {/* Maximize / Restore */}
          <button
            onClick={() => setIsMaximized(!isMaximized)}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition"
          >
            {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close */}
          <button
            onClick={() => setIsChatOpen(false)}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 bg-neutral-950/60 selection:bg-blue-600 selection:text-white">
        {messages.map((msg) => {
          // 1. Language Selection Prompt
          if (msg.type === 'language_prompt') {
            return (
              <div key={msg.id} className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/30 text-blue-400 flex items-center justify-center shrink-0 text-xs font-bold mt-1">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="flex-1 bg-neutral-900 border border-white/10 p-3.5 rounded-2xl rounded-tl-sm text-xs text-neutral-200 shadow-md">
                    <p className="whitespace-pre-line leading-relaxed">{formatMessageText(msg.text)}</p>
                  </div>
                </div>

                {/* Language Selection Buttons Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pl-9">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => handleSelectLanguage(lang.code)}
                      className={`p-2 rounded-xl text-left border transition flex flex-col justify-between ${
                        chatLanguage === lang.code
                          ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg shadow-blue-500/10'
                          : 'bg-neutral-900/80 hover:bg-neutral-800 border-white/10 hover:border-white/20 text-neutral-300'
                      }`}
                    >
                      <span className="text-base">{lang.flag}</span>
                      <span className="font-bold text-xs mt-1 text-white">{lang.native}</span>
                      <span className="text-[10px] text-neutral-400">{lang.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          }

          // 2. Quick Menu Prompt & Buttons
          if (msg.type === 'quick_menu') {
            return (
              <div key={msg.id} className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/30 text-blue-400 flex items-center justify-center shrink-0 text-xs font-bold mt-1">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="flex-1 bg-neutral-900 border border-white/10 p-3.5 rounded-2xl rounded-tl-sm text-xs text-neutral-200 shadow-md">
                    <p className="whitespace-pre-line leading-relaxed">{formatMessageText(msg.text)}</p>
                  </div>
                </div>

                {/* 9 Quick Menu Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-9">
                  {msg.items.map((item) => {
                    const IconComponent = ICON_MAP[item.icon] || Tag;
                    const isLangChange = item.id === 'change_language';

                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelectQuery(item.id)}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2.5 group ${
                          isLangChange
                            ? 'bg-amber-950/20 hover:bg-amber-900/30 border-amber-500/30 text-amber-300'
                            : 'bg-neutral-900 hover:bg-neutral-800/90 border-white/10 hover:border-blue-500/50 text-neutral-200'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                            isLangChange
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-blue-600/20 text-blue-400 group-hover:bg-blue-600 group-hover:text-white'
                          }`}
                        >
                          <IconComponent className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-xs text-white truncate">{item.label}</div>
                          <div className="text-[10px] text-neutral-400 truncate">{item.desc}</div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          // 3. User Message
          if (msg.sender === 'user') {
            return (
              <div key={msg.id} className="flex justify-end items-end gap-2">
                <div className="max-w-[85%] bg-blue-600 text-white p-3 rounded-2xl rounded-tr-sm text-xs shadow-md">
                  <p className="whitespace-pre-line">{msg.text}</p>
                  <span className="text-[9px] text-blue-200 mt-1 block text-right">{msg.time}</span>
                </div>
                <div className="w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px] font-bold">
                  {user?.name?.charAt(0) || 'U'}
                </div>
              </div>
            );
          }

          // 4. Query Result Card
          if (msg.type === 'query_result') {
            return (
              <div key={msg.id} className="space-y-1 pl-9">
                <QueryResultCard queryId={msg.queryId} queryTitle={msg.queryTitle} />
                <span className="text-[9px] text-neutral-500 block">{msg.time}</span>
              </div>
            );
          }

          // 5. Rich AI Text Message (matching AI Copilot Photo 1 layout)
          const qa = msg.queryAnalysis;
          const sentimentColor =
            qa?.sentiment === 'Positive'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : qa?.sentiment === 'Negative'
              ? 'bg-red-500/15 text-red-300 border-red-500/30'
              : 'bg-slate-700/40 text-slate-300 border-slate-600/40';

          return (
            <div key={msg.id} className="flex items-start gap-2.5">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold mt-1 ${
                  msg.isHumanAgent
                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                    : 'bg-blue-600/30 text-blue-400'
                }`}
              >
                {msg.isHumanAgent ? '👤' : <Bot className="w-4 h-4" />}
              </div>
              <div className="flex-1 space-y-1.5 min-w-0">
                {/* Top Metadata Row */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="font-bold text-white">
                    {msg.isHumanAgent ? (msg.agentName || 'Support Specialist') : 'JioCare AI'}
                  </span>
                  <span className="text-neutral-500">• {msg.time}</span>
                  {msg.isHumanAgent ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 font-semibold">
                      Live Human Agent
                    </span>
                  ) : (
                    msg.model && (
                      <span className="px-2 py-0.5 rounded bg-blue-600/15 text-blue-300 border border-blue-500/30 font-medium">
                        {msg.model}
                      </span>
                    )
                  )}
                  {!msg.isHumanAgent && msg.latencyMs && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                      ⚡ {msg.latencyMs}ms
                    </span>
                  )}
                </div>

                {/* Main Bubble */}
                <div
                  className={`p-3.5 rounded-2xl rounded-tl-sm text-xs text-neutral-200 shadow-md space-y-2.5 border ${
                    msg.isHumanAgent
                      ? 'bg-emerald-950/30 border-emerald-500/30'
                      : 'bg-neutral-900 border-white/10'
                  }`}
                >
                  <p className="whitespace-pre-line leading-relaxed">{formatMessageText(msg.text)}</p>

                  {(msg.showMenuAction || msg.suggestedQueryId) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.suggestedQueryId && (
                        <button
                          onClick={() => handleSelectQuery(msg.suggestedQueryId)}
                          className="px-3 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition flex items-center gap-1.5"
                        >
                          <span>⚡ Run Diagnostic / Action Card</span>
                        </button>
                      )}
                      {msg.showMenuAction && (
                        <button
                          onClick={() => initQuickMenu(chatLanguage || 'en')}
                          className="px-3 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-semibold transition flex items-center gap-1.5"
                        >
                          <span>📋 Open Quick Menu</span>
                        </button>
                      )}
                      {msg.intent !== 'Human-in-the-Loop Escalation' && (
                        <button
                          onClick={() => escalateToHumanAgent(`Customer escalated from "${msg.intent || 'Chat'}"`)}
                          className="px-3 py-1 rounded-lg bg-amber-600/15 hover:bg-amber-600/25 text-amber-300 border border-amber-500/30 text-[11px] font-semibold transition flex items-center gap-1.5"
                        >
                          <span>👤 Human Agent</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Query Analysis Pill + Speak + Copy bar */}
                  <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                    {qa ? (
                      <button
                        onClick={() => openAnalysisModal(qa)}
                        className="px-2.5 py-1 rounded-lg bg-blue-950/60 hover:bg-blue-900/60 border border-blue-500/30 text-[11px] text-blue-300 font-semibold flex items-center gap-1.5 transition"
                      >
                        <Sparkles className="w-3 h-3 text-cyan-400" />
                        <span>Query Analysis: {qa.intent}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-1 text-neutral-400">
                      <button
                        onClick={() => handleSpeak(msg.id, msg.text)}
                        title={speakingId === msg.id ? 'Stop speaking' : 'Read reply aloud'}
                        className={`px-2 py-1 rounded-lg hover:bg-white/10 transition flex items-center gap-1 text-[10px] font-semibold ${
                          speakingId === msg.id ? 'text-cyan-300 bg-cyan-500/15' : 'hover:text-white'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {speakingId === msg.id && <span>Speaking...</span>}
                      </button>
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        title="Copy reply"
                        className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition"
                      >
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Sentiment & Urgency Pills */}
                {qa && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className={`px-2 py-0.5 rounded-full border font-semibold ${sentimentColor}`}>
                      {qa.sentiment} ({Math.round((qa.sentimentScore || 0.75) * 100)}%)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-neutral-900 border border-white/10 text-neutral-300 font-medium">
                      Urgency: {qa.urgency}
                    </span>
                    {msg.ticketId && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-600/15 border border-blue-500/25 text-blue-300 font-mono">
                        #{msg.ticketId}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex items-center gap-2 pl-9 text-xs text-neutral-400">
            <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce" />
            <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce [animation-delay:0.2s]" />
            <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce [animation-delay:0.4s]" />
            <span className="text-[11px] ml-1">Jio Care Assistant is typing...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Menu Shortcut Strip */}
      <div className="px-3 py-1.5 bg-neutral-900/90 border-t border-white/5 flex items-center justify-between text-[11px]">
        <button
          onClick={() => initQuickMenu(chatLanguage || 'en')}
          className="text-blue-400 hover:text-blue-300 font-medium flex items-center gap-1.5 transition"
        >
          <span>📋 Show Quick Menu</span>
        </button>

        <button
          onClick={() => handleSelectQuery('change_language')}
          className="text-neutral-400 hover:text-neutral-200 flex items-center gap-1 transition"
        >
          <Globe className="w-3 h-3 text-neutral-400" />
          <span>Language: {currentLangObj ? currentLangObj.name : 'Select'}</span>
        </button>
      </div>

      {/* Input Bar with Voice Microphone */}
      <form onSubmit={handleSubmit} className="p-3 bg-neutral-900 border-t border-white/10 rounded-b-2xl space-y-1.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Voice Input"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition shrink-0 ${
              isListening
                ? 'bg-red-600/20 border-red-500 text-red-400 animate-pulse'
                : 'bg-neutral-950 border-white/10 text-neutral-400 hover:text-white'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder={
              chatLanguage === 'hi'
                ? 'अपना सवाल यहाँ टाइप करें...'
                : chatLanguage === 'mr'
                ? 'तुमचा प्रश्न येथे टाइप करा...'
                : 'Describe your issue, ask about 5G, plans, fiber, or OTT...'
            }
            className="flex-1 bg-neutral-950 border border-white/10 focus:border-blue-500 rounded-xl px-3.5 py-2 text-xs text-white placeholder-neutral-500 outline-none transition"
          />
          <button
            type="submit"
            disabled={!inputVal.trim()}
            className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white flex items-center justify-center transition shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center justify-between text-[10px] text-neutral-500 px-1">
          <span>Natural Query Understanding &amp; Intent Classifier Enabled</span>
          <span>Press Enter to send</span>
        </div>
      </form>

      {/* Query Analysis Modal */}
      {isAnalysisModalOpen && selectedAnalysis && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-neutral-950 border border-blue-500/30 rounded-2xl shadow-2xl overflow-hidden text-xs">
            <div className="p-4 bg-neutral-900 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-white text-sm">AI Query Analysis Breakdown</span>
              </div>
              <button
                onClick={() => setIsAnalysisModalOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-white/5">
                  <span className="text-[10px] text-neutral-400 block">Detected Intent</span>
                  <span className="font-bold text-white">{selectedAnalysis.intent}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-white/5">
                  <span className="text-[10px] text-neutral-400 block">Category &amp; Confidence</span>
                  <span className="font-bold text-cyan-300">{selectedAnalysis.category} ({selectedAnalysis.confidence}%)</span>
                </div>
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-white/5">
                  <span className="text-[10px] text-neutral-400 block">Sentiment</span>
                  <span className="font-bold text-emerald-300">
                    {selectedAnalysis.sentiment} ({Math.round((selectedAnalysis.sentimentScore || 0.75) * 100)}%)
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-white/5">
                  <span className="text-[10px] text-neutral-400 block">Urgency &amp; SLA</span>
                  <span className="font-bold text-amber-300">{selectedAnalysis.urgency} ({selectedAnalysis.slaMinutes}m)</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-neutral-900 border border-white/5 space-y-1">
                <span className="text-[10px] text-neutral-400 uppercase font-bold">Recommended Action</span>
                <p className="text-neutral-200">{selectedAnalysis.recommendedAction}</p>
              </div>

              {Array.isArray(selectedAnalysis.reasoningSteps) && (
                <div className="p-3 rounded-xl bg-neutral-900 border border-white/5 space-y-1.5">
                  <span className="text-[10px] text-neutral-400 uppercase font-bold">AI Reasoning Steps</span>
                  <ul className="space-y-1 text-neutral-300 list-disc list-inside">
                    {selectedAnalysis.reasoningSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

