import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const TicketContext = createContext(null);

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const formatRelativeTime = (isoString) => {
  if (!isoString) return 'Just now';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(isoString).toLocaleDateString();
};

const normalizeTicket = (t) => {
  const rawPriority = (t.priority || 'Medium').toLowerCase();
  const mappedPriority =
    rawPriority === 'urgent' || rawPriority === 'critical'
      ? 'Critical'
      : rawPriority === 'high'
      ? 'High'
      : rawPriority === 'low'
      ? 'Low'
      : 'Normal';

  return {
    id: t.id,
    userId: t.userId || null,
    customer: t.customer || 'Customer',
    company: t.company || (t.phone ? `+91 ${t.phone}` : 'MyJio Customer'),
    email: t.email || '',
    phone: t.phone || '',
    tier: t.tier || 'Jio Prime',
    subject: t.subject || 'Support Request',
    description: t.description || '',
    category: t.category || 'General Support',
    priority: mappedPriority,
    status: t.status || 'Open',
    sentiment: t.sentiment || (mappedPriority === 'Critical' ? 'Negative' : 'Neutral'),
    assignedTo: t.assignedTo || 'Unassigned',
    time: formatRelativeTime(t.updatedAt || t.createdAt),
    slaRemaining: t.slaRemaining || (t.status === 'Solved' ? 'Met' : '1h 30m'),
    slaStatus: t.slaStatus || (mappedPriority === 'Critical' ? 'warning' : 'good'),
    channel: t.channel || 'web',
    action: t.action || `Ticket ${t.status || 'Open'}`,
    messages: Array.isArray(t.messages) && t.messages.length > 0
      ? t.messages
      : [
          {
            sender: 'customer',
            name: t.customer || 'Customer',
            text: t.description || t.subject || 'Support request submitted.',
            time: formatRelativeTime(t.createdAt)
          }
        ],
    internalNotes: Array.isArray(t.internalNotes) ? t.internalNotes : [],
    createdAt: t.createdAt,
    updatedAt: t.updatedAt
  };
};

export function TicketProvider({ children }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshTickets = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/tickets`);
      const json = await response.json();
      if (response.ok && json.success && Array.isArray(json.data)) {
        setTickets(json.data.map(normalizeTicket));
      }
    } catch (err) {
      console.error('[Tickets] Failed to fetch tickets from MongoDB:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTickets();
    const interval = setInterval(() => {
      refreshTickets(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [refreshTickets]);

  const persistTicketUpdate = async (ticketId, updates) => {
    const payload = {
      ...updates,
      updatedAt: new Date().toISOString()
    };

    try {
      const response = await fetch(`${API_URL}/api/v1/tickets/${encodeURIComponent(ticketId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await response.json();
      if (response.ok && json.success && json.data) {
        const updated = normalizeTicket(json.data);
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
        return updated;
      }
    } catch (err) {
      console.error(`[Tickets] Failed to update ticket ${ticketId}:`, err);
    }
    return null;
  };

  const escalateTicket = async (ticketId, agentName = 'Support Staff') => {
    const existing = tickets.find((t) => t.id === ticketId);
    const updatedNotes = [
      ...(existing?.internalNotes || []),
      `Escalated to Manager by ${agentName} at ${new Date().toLocaleTimeString()}`
    ];

    await persistTicketUpdate(ticketId, {
      priority: 'Urgent',
      status: 'Escalated',
      sentiment: 'Negative',
      slaStatus: 'warning',
      action: `Escalated by ${agentName}: Requires Manager Review`,
      internalNotes: updatedNotes
    });
  };

  const solveTicket = async (ticketId, agentName = 'Operations Manager') => {
    await persistTicketUpdate(ticketId, {
      status: 'Solved',
      priority: 'Low',
      slaRemaining: 'Met',
      slaStatus: 'good',
      sentiment: 'Positive',
      action: `Resolved by ${agentName}`
    });
  };

  const addReply = async (ticketId, replyText, agentName = 'Support Staff') => {
    const existing = tickets.find((t) => t.id === ticketId);
    const newMsg = {
      sender: 'agent',
      name: agentName,
      text: replyText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    const updatedMessages = [...(existing?.messages || []), newMsg];

    await persistTicketUpdate(ticketId, {
      status: existing?.status === 'Solved' ? 'Solved' : 'Pending',
      assignedTo: agentName,
      messages: updatedMessages
    });
  };

  const addInternalNote = async (ticketId, noteText) => {
    const existing = tickets.find((t) => t.id === ticketId);
    const updatedNotes = [...(existing?.internalNotes || []), noteText];

    await persistTicketUpdate(ticketId, {
      internalNotes: updatedNotes
    });
  };

  return (
    <TicketContext.Provider
      value={{
        tickets,
        loading,
        refreshTickets,
        escalateTicket,
        solveTicket,
        addReply,
        addInternalNote,
        resetTickets: refreshTickets
      }}
    >
      {children}
    </TicketContext.Provider>
  );
}

export function useTickets() {
  const context = useContext(TicketContext);
  if (!context) {
    throw new Error('useTickets must be used within a TicketProvider');
  }
  return context;
}

export default TicketContext;
