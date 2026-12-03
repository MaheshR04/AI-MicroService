import jwt from 'jsonwebtoken';
import asyncHandler from '../utils/asyncHandler.js';
import authService from '../services/auth.service.js';
import { JWT_SECRET } from '../config/index.js';
import ApiError from '../utils/ApiError.js';

const extractUserIdFromToken = (req) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    throw new ApiError(401, 'Authentication token required.');
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded.userId;
  } catch {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }
};

/**
 * @desc Login user credentials
 * @route POST /api/v1/auth/login
 */
export const login = asyncHandler(async (req, res, next) => {
  const result = await authService.login(req.body);
  res.ok(result, "Auth Login API Working - Controller Active");
});

/**
 * @desc Register user details
 * @route POST /api/v1/auth/register
 */
export const register = asyncHandler(async (req, res, next) => {
  const result = await authService.register(req.body);
  res.created(result, "Auth Register API Working - Controller Active");
});

/**
 * @desc Get current authenticated user profile
 * @route GET /api/v1/auth/me
 */
export const getMe = asyncHandler(async (req, res) => {
  const userId = extractUserIdFromToken(req);
  const user = await authService.getProfile(userId);
  res.ok({ user }, "Profile retrieved successfully");
});

/**
 * @desc Update current authenticated user profile
 * @route PUT /api/v1/auth/profile
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const userId = extractUserIdFromToken(req);
  const user = await authService.updateProfile(userId, req.body);
  res.ok({ user }, "Profile updated successfully");
});
