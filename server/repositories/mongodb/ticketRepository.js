import mongoose from 'mongoose';
import { TicketRepository } from '../interfaces.js';
import MongoBaseRepository from './baseRepository.js';

class MongoTicketRepository extends TicketRepository {
  constructor() {
    super();
    this.store = new MongoBaseRepository('tickets');
  }

  async findAll(filter = {}) {
    if (mongoose.connection.readyState !== 1) {
      const error = new Error('Database temporarily unavailable');
      error.statusCode = 503;
      throw error;
    }
    const query = {};
    if (filter.userId) {
      query.userId = filter.userId;
    }
    return this.store.collection
      .find(query, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findById(id) {
    const ticket = await this.store.collection.findOne({ id }, { projection: { _id: 0 } });
    return ticket || null;
  }

  async findByUserId(userId) {
    if (!userId) return null;
    const ticket = await this.store.collection.findOne(
      { userId },
      { projection: { _id: 0 }, sort: { createdAt: 1 } }
    );
    return ticket || null;
  }

  async create(ticket) {
    await this.store.collection.insertOne({ ...ticket });
    return { ...ticket };
  }

  async updateById(id, updates) {
    const result = await this.store.collection.findOneAndUpdate(
      { id },
      { $set: { ...updates, id } },
      { projection: { _id: 0 }, returnDocument: 'after' }
    );

    return this.store.withoutMongoId(result);
  }

  async deleteById(id) {
    const result = await this.store.collection.deleteOne({ id });
    return result.deletedCount > 0;
  }
}

export default MongoTicketRepository;
