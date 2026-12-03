import repositoryFactory from '../repositories/repositoryFactory.js';

class AuthService {
  constructor(authRepository = null) {
    this.authRepository = authRepository;
  }

  get repository() {
    return this.authRepository || repositoryFactory.getAuthRepository();
  }

  async login(credentials) {
    return this.repository.login(credentials);
  }

  async register(userDetails) {
    return this.repository.register(userDetails);
  }

  async getProfile(userId) {
    if (typeof this.repository.getProfile === 'function') {
      return this.repository.getProfile(userId);
    }
    return { userId };
  }

  async updateProfile(userId, updates) {
    if (typeof this.repository.updateProfile === 'function') {
      return this.repository.updateProfile(userId, updates);
    }
    return { userId, ...updates };
  }
}

export default new AuthService();
