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
      `Hello ${user?.name || 'Customer'}, welcome to JioCare 198. How can I help with your subscription or complaint today?`
  },
  '1991': {
    number: '1991',
    title: 'Recharges, Data Balance & Database Info',
    badge: 'AI IVR BOT',
    color: 'text-blue-400',
    category: 'Recharges & Balance (1991)',
    buildGreeting: (user) =>
      `Welcome to Jio 1991, ${user?.name || 'Customer'}. Your ${user?.plan || 'Jio 5G'} plan is active with ${user?.balance?.dailyRemaining || '1.68 GB'} data left today. How can I help?`
  },
  '1800-889-9999': {
    number: '1800-889-9999',
    title: 'JioFiber & AirFiber Broadband',
    badge: 'BROADBAND CARE',
    color: 'text-amber-300',
    category: 'JioFiber & AirFiber (1800-889-9999)',
    buildGreeting: (user) =>
      `Welcome to JioFiber Support, ${user?.name || 'Customer'}. How can I help with your router or broadband connection today?`
  }
};

const KOKORO_SUPPORTED_LANGS = new Set(['en', 'en-us', 'en-gb', 'hi']);

function encodeWav16kPcm16(chunks, inputSampleRate) {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  let samples = merged;
  const targetRate = 16000;
  if (inputSampleRate !== targetRate && merged.length > 1) {
    const ratio = inputSampleRate / targetRate;
    const outLen = Math.max(1, Math.round(merged.length / ratio));
    samples = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = i * ratio;
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, merged.length - 1);
      const frac = idx - i0;
      samples[i] = merged[i0] * (1 - frac) + merged[i1] * frac;
    }
  }

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (pos, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let dataPos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(dataPos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    dataPos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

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
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState('');
  const [showCaptions, setShowCaptions] = useState(false);
  const [callInput, setCallInput] = useState('');
  const [callTranscript, setCallTranscript] = useState([]);

  // Callback form state
  const [callbackSlot, setCallbackSlot] = useState('immediately');
  const [callbackSubmitted, setCallbackSubmitted] = useState(false);

  const audioRef = useRef(null);
  const recognitionRef = useRef(null);
  const transcriptEndRef = useRef(null);
  const recorderStateRef = useRef(null); // { stream, audioCtx, processor, source, chunks, sampleRate }
  const activeHelplineRef = useRef(null);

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
    if (recorderStateRef.current) {
      const { stream, audioCtx, processor, source, maxTimer } = recorderStateRef.current;
      if (maxTimer) clearTimeout(maxTimer);
      try { processor?.disconnect(); } catch {}
      try { source?.disconnect(); } catch {}
      try { stream?.getTracks()?.forEach((t) => t.stop()); } catch {}
      try { audioCtx?.close(); } catch {}
      recorderStateRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setMicLevel(0);
    setIsListeningMic(false);
  };

  const playAudioBlob = async (blob, { autoListenAfter = true } = {}) => {
    if (!blob || blob.size === 0 || isMutedAudio) {
      if (autoListenAfter && activeHelplineRef.current) {
        startMicCapture();
      }
      return false;
    }
    stopVoicePlayback();
    setIsAiSpeaking(true);
    try {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setIsAiSpeaking(false);
        if (autoListenAfter && activeHelplineRef.current) {
          startMicCapture();
        }
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setIsAiSpeaking(false);
      };
      await audio.play();
      return true;
    } catch (err) {
      console.warn('Audio playback error:', err);
      setIsAiSpeaking(false);
      return false;
    }
  };

  const playBase64Wav = async (base64Str) => {
    if (!base64Str || isMutedAudio) return false;
    try {
      const bin = atob(base64Str);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return await playAudioBlob(new Blob([bytes], { type: 'audio/wav' }));
    } catch (err) {
      console.warn('Base64 WAV decode error:', err);
      return false;
    }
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

    const activeLang = (chatLanguage || 'en').toLowerCase();
    if (KOKORO_SUPPORTED_LANGS.has(activeLang)) {
      try {
        const kokoroRes = await fetch('/api/v1/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            language: activeLang,
            format: 'wav'
          })
        });
        if (kokoroRes.ok) {
          const blob = await kokoroRes.blob();
          if (await playAudioBlob(blob)) return;
        }
      } catch (err) {
        console.warn('Kokoro TTS error, falling back:', err);
      }
    }

    try {
      const res = await fetch('/api/v1/chat/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, lang: chatLanguage || 'en' })
      });
      if (res.ok) {
        const blob = await res.blob();
        if (await playAudioBlob(blob)) return;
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

    activeHelplineRef.current = helplineKey;
    setMicError('');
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

  const processRecordedVoiceBlob = async (wavBlob) => {
    if (!wavBlob || wavBlob.size < 1000 || !activeHelpline) return;
    const cfg = HELPLINE_CONFIGS[activeHelpline];
    const activeLang = (chatLanguage || 'en').toLowerCase();
    const useKokoroAudio = KOKORO_SUPPORTED_LANGS.has(activeLang);
    const sessionId = `voice_${activeHelpline}_${user?.userId || 'guest'}`;

    setIsAiThinking(true);
    try {
      const formData = new FormData();
      formData.append('file', wavBlob, 'voice_query.wav');
      formData.append('session_id', sessionId);
      formData.append('language', activeLang);
      if (user?.userId) formData.append('user_id', user.userId);
      formData.append('include_audio', useKokoroAudio ? 'true' : 'false');

      const res = await fetch('/api/v1/voice/chat', {
        method: 'POST',
        body: formData
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.detail || 'Voice AI service failed to process audio.');
      }

      const data = json.data || {};
      const sttStatus = data?.stt?.status;
      if (sttStatus === 'silence' || sttStatus === 'unclear' || !data?.transcript?.trim()) {
        const noticeTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setCallTranscript((prev) => [
          ...prev,
          {
            sender: 'ai',
            name: `Jio ${cfg.number} AI Voice`,
            text: "I didn't catch that clearly. Please tap the mic and speak your query again.",
            time: noticeTime
          }
        ]);
        setIsAiThinking(false);
        return;
      }

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCallTranscript((prev) => [
        ...prev,
        { sender: 'user', name: user?.name || 'You', text: data.transcript, time: nowTime },
        { sender: 'ai', name: `Jio ${cfg.number} AI Voice`, text: data.reply, time: nowTime }
      ]);
      setIsAiThinking(false);

      createSupportTicket(
        `📞 ${cfg.number} Voice Query: ${data.transcript.slice(0, 50)}`,
        'Medium',
        data.transcript,
        {
          category: cfg.category,
          channel: 'voice_call',
          action: `AI Voice Replied (${cfg.number})`,
          messages: [
            { sender: 'customer', name: user?.name || 'Customer', text: data.transcript, time: nowTime },
            { sender: 'system', name: `Jio ${cfg.number} AI Voice`, text: data.reply, time: nowTime }
          ]
        }
      );

      if (data?.audio?.base64 && useKokoroAudio) {
        await playBase64Wav(data.audio.base64);
      } else {
        await speakCallText(data.reply);
      }
    } catch (err) {
      console.error('Voice call pipeline error:', err);
      const errTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCallTranscript((prev) => [
        ...prev,
        {
          sender: 'ai',
          name: `Jio ${cfg.number} AI Voice`,
          text: 'Sorry, I had trouble reaching the voice AI service. Please try speaking again or type your query.',
          time: errTime
        }
      ]);
      setIsAiThinking(false);
    }
  };

  const flushAndSendRecording = async () => {
    const state = recorderStateRef.current;
    if (!state || state.flushed) return;
    state.flushed = true;
    const { chunks, sampleRate, hadSpeech } = state;
    stopMic();
    if (!hadSpeech && chunks.length < 4) return;
    const wavBlob = encodeWav16kPcm16(chunks, sampleRate);
    await processRecordedVoiceBlob(wavBlob);
  };

  const startMicCapture = async () => {
    if (recorderStateRef.current || !activeHelplineRef.current) return;
    setMicError('');
    stopVoicePlayback();

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        const chunks = [];

        const state = {
          stream,
          audioCtx,
          processor,
          source,
          chunks,
          sampleRate: audioCtx.sampleRate,
          hadSpeech: false,
          silenceStartMs: null,
          flushed: false,
          maxTimer: null
        };

        state.maxTimer = setTimeout(() => {
          flushAndSendRecording();
        }, 12000);

        processor.onaudioprocess = (e) => {
          if (state.flushed) return;
          const input = e.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(input));

          let sumSq = 0;
          for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
          const rms = Math.sqrt(sumSq / input.length);
          setMicLevel(Math.min(100, Math.round(rms * 500)));

          const now = Date.now();
          if (rms > 0.012) {
            state.hadSpeech = true;
            state.silenceStartMs = null;
          } else if (state.hadSpeech) {
            if (!state.silenceStartMs) {
              state.silenceStartMs = now;
            } else if (now - state.silenceStartMs > 700) {
              flushAndSendRecording();
            }
          }
        };

        source.connect(processor);
        processor.connect(audioCtx.destination);
        recorderStateRef.current = state;
        setIsListeningMic(true);
        return;
      } catch (err) {
        const msg = err?.name === 'NotAllowedError'
          ? 'Microphone permission blocked. Click the lock/mic icon in your browser address bar and allow Microphone.'
          : err?.name === 'NotFoundError'
            ? 'No microphone detected on this device.'
            : `Microphone error: ${err?.message || 'Unable to access microphone.'}`;
        setMicError(msg);
        console.warn('Microphone capture failed:', err);
      }
    } else {
      setMicError('Microphone capture requires HTTPS or localhost.');
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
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

  const toggleCallMic = async () => {
    if (isListeningMic) {
      if (recorderStateRef.current) {
        await flushAndSendRecording();
      } else {
        stopMic();
      }
      return;
    }
    await startMicCapture();
  };

  const handleEndHelplineCall = () => {
    activeHelplineRef.current = null;
    stopVoicePlayback();
    stopMic();
    setActiveHelpline(null);
    setCallTranscript([]);
    setMicError('');
    setShowCaptions(false);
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

            {/* Voice Call Center Stage (Real Phone Call UI; captions toggleable) */}
            <div className="flex-1 min-h-[210px] flex flex-col items-center justify-center p-4 rounded-xl bg-black/50 border border-white/5 space-y-3">
              <div
                className={`w-20 h-20 rounded-full flex items-center justify-center transition-all ${
                  isAiSpeaking
                    ? 'bg-emerald-500/25 border-2 border-emerald-400 text-emerald-300 animate-pulse shadow-lg shadow-emerald-500/20'
                    : isListeningMic
                      ? 'bg-red-500/25 border-2 border-red-400 text-red-300 animate-pulse shadow-lg shadow-red-500/20'
                      : isAiThinking
                        ? 'bg-cyan-500/20 border-2 border-cyan-400 text-cyan-300 animate-pulse'
                        : 'bg-neutral-900 border border-white/15 text-neutral-300'
                }`}
              >
                {isListeningMic ? <Mic className="w-8 h-8" /> : <Bot className="w-8 h-8" />}
              </div>

              <div className="text-center space-y-1">
                <p className="text-xs font-semibold text-white">
                  {isAiSpeaking
                    ? 'AI Assistant is speaking...'
                    : isListeningMic
                      ? 'Listening... Speak now (auto-sends when you pause)'
                      : isAiThinking
                        ? 'Understanding your voice & preparing reply...'
                        : 'Tap Mic below to speak'}
                </p>
                {isListeningMic && (
                  <div className="w-44 h-1.5 mx-auto bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-red-400 transition-all duration-75"
                      style={{ width: `${Math.max(8, micLevel)}%` }}
                    />
                  </div>
                )}
              </div>

              {micError && (
                <div className="w-full p-2.5 rounded-lg bg-red-950/60 border border-red-500/40 text-[11px] text-red-200 text-center">
                  {micError}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowCaptions((v) => !v)}
                className="text-[11px] text-neutral-400 hover:text-white underline transition"
              >
                {showCaptions ? 'Hide Captions' : 'Show Live Captions'}
              </button>

              {showCaptions && (
                <div className="w-full max-h-[140px] overflow-y-auto space-y-2 p-2.5 rounded-lg bg-neutral-950/80 border border-white/10 text-xs">
                  {callTranscript.map((item, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded-lg ${
                        item.sender === 'user'
                          ? 'bg-blue-600/20 border border-blue-500/30 text-blue-100 ml-6'
                          : 'bg-neutral-900 border border-white/10 text-neutral-200 mr-4'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-neutral-400 mb-0.5">
                        <span className="font-bold text-white flex items-center gap-1">
                          {item.sender === 'ai' && <Sparkles className="w-3 h-3 text-cyan-400" />}
                          {item.name}
                        </span>
                        <span>{item.time}</span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-line">{item.text}</p>
                    </div>
                  ))}
                  <div ref={transcriptEndRef} />
                </div>
              )}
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
