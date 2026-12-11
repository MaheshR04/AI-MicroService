import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthRepository } from '../interfaces.js';
import MongoBaseRepository from './baseRepository.js';
import { JWT_SECRET } from '../../config/index.js';

class MongoAuthRepository extends AuthRepository {
  constructor() {
    super();
    this.store = new MongoBaseRepository('users');
    const ensureIndexes = () => {
      this.store.collection.createIndex({ email: 1 }, { unique: true, background: true }).catch(() => { });
      this.store.collection.createIndex({ userId: 1 }, { unique: true, background: true }).catch(() => { });
    };
    if (mongoose.connection.readyState === 1) {
      ensureIndexes();
    } else {
      mongoose.connection.once('connected', ensureIndexes);
    }
  }

  async register(userDetails = {}) {
    const {
      name,
      email,
      password,
      role,
      company,
      title,
      phone,
      serviceType,
      plan
    } = userDetails;

    if (!email || !password) {
      const err = new Error('Email and password are required.');
      err.statusCode = 400;
      throw err;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone ? String(phone).replace(/\D/g, '').slice(-10) : '';
    const existing = await this.store.collection.findOne(
      cleanPhone
        ? { $or: [{ email: cleanEmail }, { phone: cleanPhone }] }
        : { email: cleanEmail }
    );

    if (existing) {
      const err = new Error(
        existing.email === cleanEmail
          ? `An account with email "${email}" already exists.`
          : `An account with mobile number "${cleanPhone}" already exists.`
      );
      err.statusCode = 409;
      throw err;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password.trim(), salt);
    const userRole = (role || 'customer').toLowerCase();
    const effectivePhone = cleanPhone || `${Math.floor(7000000000 + Math.random() * 2999999999)}`;

    const newUser = {
      userId: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: (name || 'Jio User').trim(),
      email: cleanEmail,
      phone: effectivePhone,
      passwordHash,
      role: userRole,
      title: (title || (userRole === 'manager' ? 'Operations Manager' : userRole === 'agent' ? 'Support Specialist' : 'Jio Prime Member')).trim(),
      company: (company || 'Reliance Jio / Netflix Bundle').trim(),
      serviceType: (serviceType || 'Jio True 5G (Prepaid)').trim(),
      plan: (plan || '₹349 Unlimited 5G Super Plan').trim(),
      accountNumber: `JIO-${effectivePhone}`,
      fiberId: `JIO-FBR-${effectivePhone.slice(-6)}`,
      kycStatus: 'Verified (Biometric Aadhaar)',
      puk1: String(Math.floor(10000000 + Math.random() * 89999999)),
      puk2: String(Math.floor(10000000 + Math.random() * 89999999)),
      balance: {
        dailyRemaining: '1.68 GB / 2.0 GB',
        unlimited5G: 'Active & Uncapped',
        validityDays: '23 Days left',
        smsRemaining: '98 / 100 SMS',
        voice: 'Unlimited Local + STD'
      },
      status: 'ACTIVE',
      createdAt: new Date().toISOString()
    };

    await this.store.collection.insertOne(newUser);

    const token = jwt.sign(
      { userId: newUser.userId, email: newUser.email, role: newUser.role },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    const sanitized = this.store.withoutMongoId(newUser);
    delete sanitized.passwordHash;

    return {
      user: sanitized,
      token
    };
  }

  async login(credentials = {}) {
    const { email, phone, identifier, password } = credentials;
    const rawId = (identifier || email || phone || '').trim();

    if (!rawId || !password) {
      const err = new Error('Email/Mobile and password are required.');
      err.statusCode = 400;
      throw err;
    }

    const cleanEmail = rawId.toLowerCase();
    const cleanPhone = rawId.replace(/\D/g, '').slice(-10);

    const query = rawId.includes('@')
      ? { email: cleanEmail }
      : { $or: [{ email: cleanEmail }, { phone: cleanPhone }] };

    const user = await this.store.collection.findOne(query);

    if (!user) {
      const err = new Error('Invalid credentials. Please check your email/mobile and password.');
      err.statusCode = 401;
      throw err;
    }

    const isMatch = await bcrypt.compare(password.trim(), user.passwordHash || '');
    if (!isMatch) {
      const err = new Error('Invalid credentials. Please check your email/mobile and password.');
      err.statusCode = 401;
      throw err;
    }

    const token = jwt.sign(
      { userId: user.userId, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    const sanitized = this.store.withoutMongoId(user);
    delete sanitized.passwordHash;

    return {
      user: sanitized,
      token
    };
  }

  async getProfile(userId) {
    const user = await this.store.collection.findOne({ userId }, { projection: { _id: 0, passwordHash: 0 } });
    if (!user) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }
    return user;
  }

  async updateProfile(userId, updates = {}) {
    const allowedFields = ['name', 'phone', 'serviceType', 'plan', 'company', 'title'];
    const safeUpdates = {};
    for (const key of allowedFields) {
      if (updates[key] !== undefined && String(updates[key]).trim() !== '') {
        safeUpdates[key] = String(updates[key]).trim();
      }
    }
    if (safeUpdates.phone) {
      const cleanPhone = safeUpdates.phone.replace(/\D/g, '').slice(-10);
      safeUpdates.phone = cleanPhone;
      safeUpdates.accountNumber = `JIO-${cleanPhone}`;
    }
    safeUpdates.updatedAt = new Date().toISOString();

    const updated = await this.store.collection.findOneAndUpdate(
      { userId },
      { $set: safeUpdates },
      { projection: { _id: 0, passwordHash: 0 }, returnDocument: 'after' }
    );

    if (!updated) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }
    return this.store.withoutMongoId(updated);
  }
}

export default MongoAuthRepository;
