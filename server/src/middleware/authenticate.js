import { verifyAccessToken } from '../utils/token.js';
import { authRepository } from '../modules/auth/auth.repository.js';
import { getWardenActiveHostelIds } from './authorize.js';
import { AppError } from '../utils/AppError.js';

/**
 * JWT Authentication Middleware.
 * Validates 'Authorization: Bearer <token>' header.
 * Attaches the authenticated user object, scope, and active warden hostelIds to req.user.
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token missing or malformed', 401);
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError('Authentication token has expired', 401);
      }
      throw new AppError('Invalid authentication token', 401);
    }

    if (decoded.purpose && decoded.purpose !== 'access') {
      throw new AppError('Invalid token purpose', 401);
    }

    const user = await authRepository.findById(decoded.sub);
    if (!user) {
      throw new AppError('User belonging to this token no longer exists', 401);
    }

    if (user.status === 'suspended' || user.status === 'departed') {
      throw new AppError('Account is suspended or inactive', 403);
    }

    if (user.tokenVersion && decoded.tokenVersion !== user.tokenVersion) {
      throw new AppError('Session invalidated. Please log in again.', 401);
    }

    const hostelIds =
      user.role === 'warden' ? await getWardenActiveHostelIds(user.id) : [];

    req.user = {
      ...user,
      hostelIds,
      scope: user.status === 'pending_verification' ? 'restricted' : 'full',
    };
    next();
  } catch (error) {
    next(error);
  }
};

export default authenticate;
