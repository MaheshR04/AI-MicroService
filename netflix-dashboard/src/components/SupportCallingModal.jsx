import React, { useState, useEffect, useRef } from 'react';
import { useNetflixSupport } from '../context/NetflixSupportContext';
import { generateSmartJioReply } from '../services/jioAiEngine';
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Clock,
  CheckCircle2,
  X,
  MessageSquare,
  Headphones,
  Bot,
  Send,
  Sparkles
} from 'lucide-react';

const HELPLINE_CONFIGS = {
  '198': {
    number: '198',
    title: 'Subscription, Complaints & Escalation',
    badge: 'TOLL FREE • 24x7',
    color: 'text-emerald-400',
    category: 'Subscription & Complaints (198)',
    buildGreeting: (user) =>
      `Hello ${user?.name || 'Customer'}, welcome to JioCare 198 Subscription and Complaints Desk. ` +
      `Your active plan is ${user?.plan || 'Jio True 5G'}. ` +
      `Please tell me your query regarding your subscription, Netflix OTT activation, SIM status, or any service complaint.`
  },
  '1991': {
    number: '1991',
    title: 'Recharges, Data Balance & Database Info',
    badge: 'AI IVR BOT',
    color: 'text-blue-400',
    category: 'Recharges & Balance (1991)',
    buildGreeting: (user) =>
      `Welcome to Jio 1991 Balance and Recharge Assistant, ${user?.name || 'Customer'}. ` +
      `According to your database record for mobile number ${user?.phone || ''}, your current plan is ${user?.plan || '₹349 Unlimited 5G Super Plan'}. ` +
      `Your daily 4G data balance is ${user?.balance?.dailyRemaining || '1.68 GB out of 2.0 GB'}, with ${user?.balance?.validityDays || '23 days'} validity remaining and Unlimited True 5G active. ` +
      `Would you like to hear recharge offers or ask anything about your plan?`
  },
  '1800-889-9999': {
    number: '1800-889-9999',
    title: 'JioFiber & AirFiber Broadband',
    badge: 'BROADBAND CARE',
    color: 'text-amber-300',
    category: 'JioFiber & AirFiber (1800-889-9999)',
    buildGreeting: (user) =>
      `Welcome to JioFiber and AirFiber Broadband Support, ${user?.name || 'Customer'}. ` +
      `Your registered Fiber ID is ${user?.fiberId || 'JIO-FBR-884210'}. ` +
      `I can help you with router setup, optical fiber cut or red light issues, and home technician booking. How can I assist you today?`
  }
};

export default function SupportCallingModal() {
  const {
    isCallingOpen,
    setIsCallingOpen,
    setIsChatOpen,
    user,
    chatLanguage,
    createSupportTicket
  } = useNetflixSupport();

  const [activeTab, setActiveTab] = useState('helplines'); // 'helplines' | 'callback'

  // Active AI Helpline Call State
  const [activeHelpline, setActiveHelpline] = useState(null); // null | '198' | '1991' | '1800-889-9999'
  const [callSeconds, setCallSeconds] = useState(0);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isMutedAudio, setIsMutedAudio] = useState(false);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [callInput, setCallInput] = useState('');
  const [callTranscript, setCallTranscript] = useState([]);

  // Callback form state
  const [callbackSlot, setCallbackSlot] = useState('immediately');
  const [callbackSubmitted, setCallbackSubmitted] = useState(false);

  const audioRef = useRef(null);
  const recognitionRef = useRef(null);
  const transcriptEndRef = useRef(null);

  useEffect(() => {
    let interval = null;
    if (activeHelpline) {
      interval = setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
    } else {
      setCallSeconds(0);
    }
    return () => clearInterval(interval);
  }, [activeHelpline]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [callTranscript, isAiThinking]);

  const stopVoicePlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsAiSpeaking(false);
  };

  const stopMic = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListeningMic(false);
  };

  const speakCallText = async (text) => {
    if (isMutedAudio || !text) return;
    stopVoicePlayback();

    const cleanText = String(text)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/[*_`#>|•→]/g, ' ')
      .replace(/₹\s*/g, chatLanguage === 'kn' ? 'ರೂಪಾಯಿ ' : 'rupees ')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) return;
    setIsAiSpeaking(true);

    try {
      const res = await fetch('/api/v1/chat/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, lang: chatLanguage || 'en' })
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            URL.revokeObjectURL(url);
            setIsAiSpeaking(false);
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            setIsAiSpeaking(false);
          };
          await audio.play();
          return;
        }
      }
    } catch (err) {
      console.warn('Helpline TTS error:', err);
    }

    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = chatLanguage === 'hi' ? 'hi-IN' : chatLanguage === 'kn' ? 'kn-IN' : 'en-IN';
      utter.onend = () => setIsAiSpeaking(false);
      utter.onerror = () => setIsAiSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setIsAiSpeaking(false);
    }
  };

  const handleDialHelpline = async (helplineKey) => {
    const cfg = HELPLINE_CONFIGS[helplineKey];
    if (!cfg) return;

    const greeting = cfg.buildGreeting(user);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setActiveHelpline(helplineKey);
    setCallTranscript([
      { sender: 'ai', name: `Jio ${cfg.number} AI Voice`, text: greeting, time: nowTime }
    ]);

    createSupportTicket(
      `📞 Dialed ${cfg.number}: ${cfg.title}`,
      'Medium',
      `User dialed ${cfg.number} AI Voice Desk (+91 ${user?.phone})`,
      {
        category: cfg.category,
        channel: 'voice_call',
        action: `AI Voice Call Started (${cfg.number})`,
        messages: [
          { sender: 'customer', name: user?.name || 'Customer', text: `Dialed helpline ${cfg.number} (${cfg.title})`, time: nowTime },
          { sender: 'system', name: `Jio ${cfg.number} AI Voice`, text: greeting, time: nowTime }
        ]
      }
    );

    await speakCallText(greeting);
  };

  const handleSendCallQuery = async (textOverride) => {
    const q = (textOverride ?? callInput).trim();
    if (!q || !activeHelpline) return;
    setCallInput('');

    const cfg = HELPLINE_CONFIGS[activeHelpline];
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setCallTranscript((prev) => [
      ...prev,
      { sender: 'user', name: user?.name || 'You', text: q, time: nowTime }
    ]);
    setIsAiThinking(true);

    const contextPrefix = `[Active Voice Helpline: ${cfg.number} - ${cfg.title}. Keep reply concise and natural for spoken voice.] `;
    const aiRes = await generateSmartJioReply({
      message: contextPrefix + q,
      user,
      language: chatLanguage || 'en',
      conversationId: `voice_${activeHelpline}_${user?.userId || 'guest'}`
    });

    const aiTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCallTranscript((prev) => [
      ...prev,
      { sender: 'ai', name: `Jio ${cfg.number} AI Voice`, text: aiRes.reply, time: aiTime }
    ]);
    setIsAiThinking(false);

    createSupportTicket(
      `📞 ${cfg.number} Voice Query: ${q.slice(0, 50)}`,
      aiRes.priority || 'Medium',
      q,
      {
        category: cfg.category,
        channel: 'voice_call',
        action: `AI Voice Replied (${cfg.number})`,
        messages: [
          { sender: 'customer', name: user?.name || 'Customer', text: q, time: nowTime },
          { sender: 'system', name: `Jio ${cfg.number} AI Voice`, text: aiRes.reply, time: aiTime }
        ]
      }
    );

    await speakCallText(aiRes.reply);
  };

  const toggleCallMic = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (isListeningMic) {
      stopMic();
      return;
    }
    stopVoicePlayback();
    const recognition = new SpeechRecognition();
    recognition.lang = chatLanguage === 'hi' ? 'hi-IN' : chatLanguage === 'kn' ? 'kn-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setIsListeningMic(false);
      if (spoken) {
        handleSendCallQuery(spoken);
      }
    };
    recognition.onerror = () => setIsListeningMic(false);
    recognition.onend = () => setIsListeningMic(false);
    recognitionRef.current = recognition;
    setIsListeningMic(true);
    recognition.start();
  };

  const handleEndHelplineCall = () => {
    stopVoicePlayback();
    stopMic();
    setActiveHelpline(null);
    setCallTranscript([]);
  };

  const formatCallTime = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCallbackSubmit = async (e) => {
    e.preventDefault();
    await createSupportTicket(
      `📞 Customer Callback Requested (${callbackSlot})`,
      'High',
      `Customer requested immediate callback to +91 ${user?.phone}`,
      { channel: 'callback', category: 'Callback Request' }
    );
    setCallbackSubmitted(true);
    setTimeout(() => {
      setCallbackSubmitted(false);
    }, 4000);
  };

  if (!isCallingOpen) return null;

  const activeCfg = activeHelpline ? HELPLINE_CONFIGS[activeHelpline] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-neutral-950 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 bg-neutral-900 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Jio Voice &amp; Calling Support</h3>
              <p className="text-[11px] text-neutral-400">AI-powered toll-free helplines &amp; callbacks</p>
            </div>
          </div>

          <button
            onClick={() => {
              handleEndHelplineCall();
              setIsCallingOpen(false);
            }}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ACTIVE AI HELPLINE CALL VIEW */}
        {activeHelpline && activeCfg ? (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            {/* Call Status Banner */}
            <div className="p-3 rounded-xl bg-neutral-900 border border-emerald-500/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`font-black font-mono text-sm ${activeCfg.color}`}>{activeCfg.number}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                      {isAiSpeaking ? 'AI Speaking...' : isListeningMic ? 'Listening...' : 'Connected'}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-400">{activeCfg.title}</div>
                </div>
              </div>
              <span className="font-mono text-xs text-neutral-300">{formatCallTime(callSeconds)}</span>
            </div>

            {/* Live AI Voice Transcript */}
            <div className="flex-1 min-h-[200px] max-h-[300px] overflow-y-auto space-y-2.5 p-3 rounded-xl bg-black/50 border border-white/5 text-xs">
              {callTranscript.map((item, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl ${
                    item.sender === 'user'
                      ? 'bg-blue-600/20 border border-blue-500/30 text-blue-100 ml-6'
                      : 'bg-neutral-900 border border-white/10 text-neutral-200 mr-4'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-neutral-400 mb-1">
                    <span className="font-bold text-white flex items-center gap-1">
                      {item.sender === 'ai' && <Sparkles className="w-3 h-3 text-cyan-400" />}
                      {item.name}
                    </span>
                    <span>{item.time}</span>
                  </div>
                  <p className="leading-relaxed whitespace-pre-line">{item.text}</p>
                </div>
              ))}
              {isAiThinking && (
                <div className="text-[11px] text-cyan-400 flex items-center gap-2 px-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                  <span>AI Voice Assistant is preparing response...</span>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Voice + Text Input inside Call */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendCallQuery();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleCallMic}
                title="Speak your query"
                className={`p-2.5 rounded-xl border transition shrink-0 ${
                  isListeningMic
                    ? 'bg-red-600/25 border-red-500 text-red-400 animate-pulse'
                    : 'bg-neutral-900 border-white/10 text-neutral-300 hover:text-white'
                }`}
              >
                {isListeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={callInput}
                onChange={(e) => setCallInput(e.target.value)}
                placeholder="Speak via mic or type your query..."
                className="flex-1 bg-neutral-900 border border-white/10 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
              />
              <button
                type="submit"
                disabled={!callInput.trim() || isAiThinking}
                className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            {/* Bottom Call Controls */}
            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  const next = !isMutedAudio;
                  setIsMutedAudio(next);
                  if (next) stopVoicePlayback();
                }}
                className={`px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition ${
                  isMutedAudio
                    ? 'bg-amber-600/20 border-amber-500/40 text-amber-300'
                    : 'bg-neutral-900 border-white/10 text-neutral-200 hover:text-white'
                }`}
              >
                {isMutedAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{isMutedAudio ? 'Unmute Voice' : 'Mute Voice'}</span>
              </button>

              <button
                type="button"
                onClick={handleEndHelplineCall}
                className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-red-600/30 transition"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End Call</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Tab Selector (Instant Web Call removed) */}
            <div className="flex border-b border-white/10 bg-neutral-900/60 p-1 gap-1 text-xs shrink-0">
              <button
                onClick={() => setActiveTab('helplines')}
                className={`flex-1 py-2 rounded-lg font-medium transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'helplines'
                    ? 'bg-neutral-800 text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Headphones className="w-3.5 h-3.5 text-blue-400" />
                <span>Toll-Free Helplines</span>
              </button>

              <button
                onClick={() => setActiveTab('callback')}
                className={`flex-1 py-2 rounded-lg font-medium transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'callback'
                    ? 'bg-neutral-800 text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>Request Callback</span>
              </button>
            </div>

            {/* Content Area */}
            <div className="p-5 flex-1 overflow-y-auto space-y-4">
              {/* TAB 1: Toll-Free Helplines with AI Voice Assistant */}
              {activeTab === 'helplines' && (
                <div className="space-y-3">
                  <p className="text-xs text-neutral-300">
                    Official 24x7 toll-free helplines with live AI Voice Assistant:
                  </p>

                  <div className="grid gap-2.5">
                    {/* 198 */}
                    <div className="p-3 rounded-xl bg-neutral-900 border border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-black text-emerald-400 font-mono">198</span>
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.2 rounded font-bold">
                            TOLL FREE • 24x7
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white mt-0.5">Subscription &amp; Complaints Desk</div>
                        <div className="text-[10px] text-neutral-400">AI speaks &amp; asks your subscription, SIM, or coverage query</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDialHelpline('198')}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition flex items-center gap-1.5 shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" /> Dial
                      </button>
                    </div>

                    {/* 1991 */}
                    <div className="p-3 rounded-xl bg-neutral-900 border border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-black text-blue-400 font-mono">1991</span>
                          <span className="text-[10px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.2 rounded font-bold">
                            AI IVR BOT
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white mt-0.5">Recharges &amp; Data Balance</div>
                        <div className="text-[10px] text-neutral-400">AI speaks your live database plan, data balance &amp; recharge offers</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDialHelpline('1991')}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition flex items-center gap-1.5 shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" /> Dial
                      </button>
                    </div>

                    {/* 1800-889-9999 */}
                    <div className="p-3 rounded-xl bg-neutral-900 border border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-amber-300 font-mono">1800-889-9999</span>
                          <span className="text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.2 rounded font-bold">
                            BROADBAND AI
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white mt-0.5">JioFiber &amp; AirFiber Broadband</div>
                        <div className="text-[10px] text-neutral-400">Router setup, optical fiber cuts, technician booking</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDialHelpline('1800-889-9999')}
                        className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs transition flex items-center gap-1.5 shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" /> Dial
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Request Callback */}
              {activeTab === 'callback' && (
                <form onSubmit={handleCallbackSubmit} className="space-y-3">
                  <p className="text-xs text-neutral-300">
                    Don't want to wait on hold? An agent will call you directly on your verified number:
                  </p>

                  <div className="p-3 bg-neutral-900 rounded-xl border border-white/10 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-400">Callback Phone:</span>
                      <span className="text-white font-mono font-bold">+91 {user?.phone}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-400">Account:</span>
                      <span className="text-neutral-200">{user?.name}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-neutral-300">Preferred Time Window:</label>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {[
                        { id: 'immediately', label: 'Within 3 Mins' },
                        { id: '15_mins', label: 'In 15 Mins' },
                        { id: 'evening', label: 'Evening (6-8 PM)' },
                      ].map((slot) => (
                        <button
                          type="button"
                          key={slot.id}
                          onClick={() => setCallbackSlot(slot.id)}
                          className={`p-2 rounded-lg border text-center font-medium transition ${
                            callbackSlot === slot.id
                              ? 'bg-blue-600/20 border-blue-500 text-white'
                              : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
                          }`}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {callbackSubmitted ? (
                    <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-center text-xs text-emerald-300 font-semibold flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      Callback scheduled! Agent will contact +91 {user?.phone} shortly.
                    </div>
                  ) : (
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition"
                    >
                      Schedule Callback Request
                    </button>
                  )}
                </form>
              )}
            </div>
          </>
        )}

        {/* Modal Footer */}
        <div className="p-3 bg-neutral-900/80 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400 shrink-0">
          <span>Prefer typing?</span>
          <button
            onClick={() => {
              handleEndHelplineCall();
              setIsCallingOpen(false);
              setIsChatOpen(true);
            }}
            className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 transition"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Open Chat Assistant</span>
          </button>
        </div>
      </div>
    </div>
  );
}
