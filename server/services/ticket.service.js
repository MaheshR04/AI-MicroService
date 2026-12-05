import repositoryFactory from '../repositories/repositoryFactory.js';
import ApiError from '../utils/ApiError.js';

const normalizePriority = (priority) => {
  if (!priority) return 'Medium';
  const lower = String(priority).trim().toLowerCase();
  const map = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };
  return map[lower] || 'Medium';
};

class TicketService {
  constructor(ticketRepository = null) {
    this.ticketRepository = ticketRepository;
  }

  get repository() {
    return this.ticketRepository || repositoryFactory.getTicketRepository();
  }

  async getTickets(filter = {}) {
    return this.repository.findAll(filter);
  }

  async getTicketById(id) {
    const ticket = await this.repository.findById(id);

    if (!ticket) {
      throw new ApiError(404, `Ticket not found with id of ${id}`);
    }

    return ticket;
  }

  async createTicket(payload) {
    const now = new Date().toISOString();
    const incomingMessages = Array.isArray(payload.messages) && payload.messages.length > 0
      ? payload.messages
      : [
          {
            sender: 'customer',
            name: payload.customer || 'Customer',
            text: payload.description || payload.subject || 'Support request submitted.',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ];

    // Keep ONE unified conversation ticket per individual userId
    if (payload.userId && typeof this.repository.findByUserId === 'function') {
      const existing = await this.repository.findByUserId(payload.userId);
      if (existing) {
        const mergedMessages = [...(existing.messages || []), ...incomingMessages];
        const updates = {
          customer: payload.customer || existing.customer,
          phone: payload.phone || existing.phone,
          email: payload.email || existing.email,
          subject: payload.subject || existing.subject,
          description: payload.description || existing.description,
          category: payload.category || existing.category,
          queryId: payload.queryId || existing.queryId,
          channel: payload.channel || existing.channel,
          language: payload.language || existing.language,
          action: payload.action || `New activity: ${payload.subject || 'Query'}`,
          priority: normalizePriority(payload.priority || existing.priority),
          status: existing.status === 'Solved' ? 'Open' : (existing.status || 'Open'),
          messages: mergedMessages,
          updatedAt: now
        };
        return this.repository.updateById(existing.id, updates);
      }
    }

    const newTicket = {
      id: `CX-${Math.floor(Math.random() * 9000) + 1000}`,
      userId: payload.userId || null,
      customer: payload.customer || 'Unknown Customer',
      phone: payload.phone || '',
      email: payload.email || '',
      subject: payload.subject || 'Default Subject',
      description: payload.description || '',
      category: payload.category || 'General Support',
      queryId: payload.queryId || null,
      channel: payload.channel || 'web',
      language: payload.language || 'en',
      action: payload.action || 'Ticket Created',
      messages: incomingMessages,
      priority: normalizePriority(payload.priority),
      status: payload.status || 'Open',
      createdAt: now,
      updatedAt: now
    };

    return this.repository.create(newTicket);
  }

  async updateTicket(id, payload) {
    const ticket = await this.repository.updateById(id, payload);

    if (!ticket) {
      throw new ApiError(404, `Ticket not found with id of ${id}`);
    }

    return ticket;
  }

  async deleteTicket(id) {
    const deleted = await this.repository.deleteById(id);

    if (!deleted) {
      throw new ApiError(404, `Ticket not found with id of ${id}`);
    }

    return {};
  }
}

export default new TicketService();
