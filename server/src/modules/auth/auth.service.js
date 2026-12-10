import crypto from 'node:crypto';
import { authRepository } from './auth.repository.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiry,
  generateMfaToken,
  verifyMfaToken,
} from '../../utils/token.js';
import { verifyTotpToken } from '../../utils/totp.js';
import { getWardenActiveHostelIds } from '../../middleware/authorize.js';
import { AppError } from '../../utils/AppError.js';

/**
 * In-memory dev/test email outbox for password reset verification in tests.
 * Never exposed via HTTP endpoints.
 */
export const devEmailOutbox = [];

/**
 * Strips sensitive security fields from the user record before sending in response.
 * @param {Object} user
 * @returns {Object} Sanitized user profile
 */
export const sanitizeUser = (user) => {
  const {
    passwordHash,
    totpSecret,
    resetTokenHash,
    resetExpiresAt,
    ...safeUser
  } = user;
  return safeUser;
};

/**
 * Authentication Business Logic Service.
 */
class AuthService {
  async _issueSessionTokens(user, deviceId = null) {
    const hostelIds =
      user.role === 'warden' ? await getWardenActiveHostelIds(user.id) : [];

    const scope = user.status === 'pending_verification' ? 'restricted' : 'full';
    const accessToken = generateAccessToken({
      sub: user.id,
      role: user.role,
      status: user.status,
      scope,
      hostelIds,
      tokenVersion: user.tokenVersion || 1,
      purpose: 'access',
    });

    const refreshToken = generateRefreshToken();
    const tokenHash = hashToken(refreshToken);
    const expiresAt = getRefreshTokenExpiry();

    await authRepository.saveRefreshToken({
      tokenHash,
      userId: user.id,
      expiresAt,
      deviceId,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        ...sanitizeUser(user),
        hostelIds,
        scope,
      },
    };
  }

  /**
   * Register a new student account.
   */
  async register(registrationData) {
    const { universityId, rollNumber, email, password, fullName, phone, gender } = registrationData;

    const existingEmailUser = await authRepository.findByEmail(email);
    if (existingEmailUser) {
      throw new AppError('Email address is already in use', 409);
    }

    const existingRollUser = await authRepository.findByRollNumber(universityId, rollNumber);
    if (existingRollUser) {
      throw new AppError('Roll number already registered for this university', 409);
    }

    const passwordHash = await hashPassword(password);

    const newUser = await authRepository.createUser({
      universityId,
      rollNumber,
      email,
      passwordHash,
      fullName,
      phone,
      gender,
      role: 'student',
      status: 'pending_verification',
    });

    return sanitizeUser(newUser);
  }

  /**
   * Authenticate user credentials and issue tokens (or MFA challenge for super_admin).
   */
  async login({ email, password, deviceId = null }) {
    const user = await authRepository.findByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      throw new AppError('Invalid email or password', 401);
    }

    if (user.status === 'suspended' || user.status === 'departed') {
      throw new AppError('Account is suspended or inactive', 403);
    }

    if (user.role === 'super_admin' && user.totpEnabled && user.totpSecret) {
      const mfaToken = generateMfaToken(user.id);
      return {
        accessToken: null,
        refreshToken: null,
        user: sanitizeUser(user),
        requiresMfa: true,
        mfaToken,
      };
    }

    const session = await this._issueSessionTokens(user, deviceId);
    return {
      ...session,
      requiresMfa: false,
    };
  }

  /**
   * Complete super_admin TOTP verification and issue session tokens.
   */
  async verifyMfa({ token, mfaToken, deviceId = null }) {
    if (!mfaToken) {
      throw new AppError('MFA challenge token is missing', 401);
    }

    let decoded;
    try {
      decoded = verifyMfaToken(mfaToken);
    } catch {
      throw new AppError('Invalid or expired MFA challenge token', 401);
    }

    const user = await authRepository.findById(decoded.sub);
    if (!user || user.role !== 'super_admin') {
      throw new AppError('User not eligible for MFA verification', 403);
    }

    if (user.status === 'suspended' || user.status === 'departed') {
      throw new AppError('Account is suspended or inactive', 403);
    }

    if (!verifyTotpToken(token, user.totpSecret)) {
      throw new AppError('Invalid authenticator code', 401);
    }

    const session = await this._issueSessionTokens(user, deviceId);
    return {
      ...session,
      requiresMfa: false,
      mfaVerified: true,
    };
  }

  /**
   * Rotate opaque refresh token and issue a fresh access token.
   */
  async refresh(rawRefreshToken, { deviceId = null } = {}) {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token missing', 401);
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await authRepository.findRefreshToken(tokenHash);
    if (!stored) {
      throw new AppError('Invalid refresh token', 401);
    }

    await authRepository.deleteRefreshToken(tokenHash);

    if (new Date(stored.expiresAt) <= new Date()) {
      throw new AppError('Refresh token expired. Please log in again.', 401);
    }

    const user = await authRepository.findById(stored.userId);
    if (!user) {
      throw new AppError('User no longer exists', 401);
    }

    if (user.status === 'suspended' || user.status === 'departed') {
      throw new AppError('Account is suspended or inactive', 403);
    }

    return this._issueSessionTokens(user, deviceId || stored.deviceId || null);
  }

  /**
   * Revoke current refresh token.
   */
  async logout(rawRefreshToken) {
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await authRepository.deleteRefreshToken(tokenHash);
    }
    return { loggedOut: true };
  }

  /**
   * Initiate password reset flow by storing a hashed reset token (1h TTL).
   */
  async forgotPassword({ email }) {
    const user = await authRepository.findByEmail(email);
    if (user && user.status !== 'departed') {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const resetTokenHash = hashToken(rawToken);
      const resetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await authRepository.updateUser(user.id, {
        resetTokenHash,
        resetExpiresAt,
      });

      devEmailOutbox.push({
        to: user.email,
        type: 'password_reset',
        token: rawToken,
        expiresAt: resetExpiresAt,
        createdAt: new Date(),
      });
    }

    return { sent: true };
  }

  /**
   * Complete password reset, bump tokenVersion, and revoke existing refresh tokens.
   */
  async resetPassword({ token, newPassword, password }) {
    const plainPassword = newPassword || password;
    const tokenHash = hashToken(token);
    const user = await authRepository.findByResetTokenHash(tokenHash);

    if (!user) {
      throw new AppError('Invalid or expired password reset token', 400);
    }

    const passwordHash = await hashPassword(plainPassword);
    await authRepository.updateUser(user.id, {
      passwordHash,
      resetTokenHash: null,
      resetExpiresAt: null,
      tokenVersion: (user.tokenVersion || 1) + 1,
    });

    await authRepository.deleteUserRefreshTokens(user.id);
    return { reset: true };
  }
}

export const authService = new AuthService();
export { AuthService };
