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
