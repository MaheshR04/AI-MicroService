import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  RefreshCw,
  MessageSquare,
  PhoneCall,
  Bot,
  User,
  Clock,
  ChevronRight,
  Sparkles,
  Smartphone
} from 'lucide-react';
import { useChat } from '../context/ChatContext.jsx';

export default function LiveSessionsSidebar() {
  const { sendUserMessage } = useChat();
  const [sessions, setSessions] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchLiveSessions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/v1/tickets');
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        setSessions(json.data);
        if (!selectedId && json.data.length > 0) {
          setSelectedId(json.data[0].id);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch live user sessions:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    fetchLiveSessions();
    const timer = setInterval(() => fetchLiveSessions(true), 8000);
    return () => clearInterval(timer);
  }, [fetchLiveSessions]);

  const activeSession = sessions.find((s) => s.id === selectedId) || sessions[0] || null;

  const handleAnalyzeInCopilot = () => {
    if (!activeSession) return;
    const transcript = (activeSession.messages || [])
      .map((m) => `${m.name || m.sender}: ${m.text}`)
      .join('\n');
    sendUserMessage(
      `Review customer support session #${activeSession.id} for ${activeSession.customer} (+91 ${activeSession.phone || 'N/A'}, User ID: ${activeSession.userId || 'N/A'}):\nSubject: ${activeSession.subject}\n${transcript ? `Transcript:\n${transcript}` : ''}`
    );
  };

  return (
    <aside className="hidden lg:flex w-80 xl:w-96 border-r border-slate-800/80 bg-slate-950/80 flex-col h-full shrink-0">
      {/* Header */}
      <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-white">Live User Chats &amp; Calls</h2>
            <p className="text-[10px] text-slate-400">Real-time MongoDB Feed ({sessions.length})</p>
          </div>
        </div>
        <button
          onClick={() => fetchLiveSessions(false)}
          title="Refresh sessions"
          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Sessions List */}
      <div className="h-56 overflow-y-auto border-b border-slate-800/80 p-2 space-y-1.5">
        {sessions.length === 0 ? (
          <div className="text-center py-8 px-3 text-[11px] text-slate-500">
            No live user sessions in MongoDB yet. When a user chats or calls on MyJio (5176), it appears here automatically.
          </div>
        ) : (
          sessions.map((s) => {
            const isSelected = activeSession?.id === s.id;
            const isVoice = s.channel === 'voice_call' || s.channel === 'callback';
            return (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left p-2.5 rounded-xl border transition flex items-start justify-between gap-2 ${
                  isSelected
                    ? 'bg-blue-600/15 border-blue-500/40 text-white'
                    : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800/80 text-slate-300'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    {isVoice ? (
                      <PhoneCall className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <MessageSquare className="w-3 h-3 text-blue-400 shrink-0" />
                    )}
                    <span className="text-xs font-bold truncate">{s.customer || 'Customer'}</span>
                    <span className="text-[9px] font-mono text-slate-400">#{s.id}</span>
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">{s.subject}</div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{s.phone ? `+91 ${s.phone}` : s.userId || 'Web User'}</span>
                    <span>•</span>
                    <span className="text-emerald-400">{s.status || 'Open'}</span>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-1" />
              </button>
            );
          })
        )}
      </div>

      {/* Selected Session Detail & AI Transcript */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {activeSession ? (
          <>
            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{activeSession.customer}</span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                  {activeSession.priority || 'Medium'}
                </span>
              </div>
              {activeSession.userId && (
                <div className="font-mono text-[10px] text-emerald-400">
                  User ID: {activeSession.userId}
                </div>
              )}
              {activeSession.phone && (
                <div className="text-slate-400 flex items-center gap-1">
                  <Smartphone className="w-3 h-3" /> +91 {activeSession.phone}
                </div>
              )}
              {activeSession.action && (
                <div className="text-[10px] text-cyan-400 pt-1 border-t border-slate-800">
                  AI Status: {activeSession.action}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                User &amp; AI Conversation Log
              </div>
              {(activeSession.messages && activeSession.messages.length > 0
                ? activeSession.messages
                : [{ sender: 'customer', name: activeSession.customer, text: activeSession.description || activeSession.subject, time: '' }]
              ).map((m, idx) => {
                const isAI = m.sender === 'system' || m.sender === 'agent';
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                      isAI
                        ? 'bg-slate-900/90 border-blue-500/20 text-slate-200'
                        : 'bg-blue-950/30 border-slate-800 text-blue-100'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold flex items-center gap-1">
                        {isAI ? <Bot className="w-3 h-3 text-cyan-400" /> : <User className="w-3 h-3 text-blue-400" />}
                        {m.name || (isAI ? 'JioCare AI' : 'Customer')}
                      </span>
                      {m.time && (
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" /> {m.time}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-[11px]">{m.text}</p>
                  </div>
                );
              })}
            </div>

            <button
              onClick={handleAnalyzeInCopilot}
              className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-blue-600/20"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Analyze Session in AI Copilot</span>
            </button>
          </>
        ) : (
          <div className="text-xs text-slate-500 text-center py-6">
            Select a user session above to inspect AI responses.
          </div>
        )}
      </div>
    </aside>
  );
}
