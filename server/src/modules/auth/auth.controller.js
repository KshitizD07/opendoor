import env from '../../config/env.js';
import { authService } from './auth.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';
import { recordAuditLog } from '../../middleware/audit.js';

const getCookieOptions = (maxAgeMs) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
  maxAge: maxAgeMs,
});

/**
 * Auth Controller Handling HTTP Endpoints for the Auth Module.
 */
class AuthController {
  /**
   * Public Student Registration
   * Route: POST /api/v1/auth/register
   */
  async register(req, res, next) {
    try {
      const user = await authService.register(req.body);
      await recordAuditLog({
        actor: user,
        action: 'auth.register',
        entityType: 'user',
        entityId: user.id,
        afterJson: { email: user.email, role: user.role, status: user.status },
        req,
      });
      return sendCreated(
        res,
        user,
        'Registration successful. Your account is pending verification.'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Login with email + password
   * Route: POST /api/v1/auth/login
   */
  async login(req, res, next) {
    try {
      const result = await authService.login({
        email: req.body.email,
        password: req.body.password,
        deviceId: req.headers['x-device-id'] || null,
      });

      if (result.requiresMfa && result.mfaToken) {
        res.cookie('mfaChallenge', result.mfaToken, getCookieOptions(5 * 60 * 1000));
        return sendSuccess(
          res,
          {
            accessToken: null,
            user: result.user,
            requiresMfa: true,
            mfaToken: result.mfaToken,
          },
          'MFA verification required'
        );
      }

      const refreshMaxAge = env.JWT_REFRESH_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000;
      res.cookie('refreshToken', result.refreshToken, getCookieOptions(refreshMaxAge));

      await recordAuditLog({
        actor: result.user,
        action: 'auth.login',
        entityType: 'user',
        entityId: result.user.id,
        req,
      });

      return sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          user: result.user,
          requiresMfa: false,
        },
        'Login successful'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Super Admin TOTP MFA verification
   * Route: POST /api/v1/auth/mfa/verify
   */
  async verifyMfa(req, res, next) {
    try {
      const bearer = req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.split(' ')[1]
        : null;
      const mfaToken = req.body.mfaToken || req.cookies?.mfaChallenge || bearer;

      const result = await authService.verifyMfa({
        token: req.body.code || req.body.token,
        mfaToken,
        deviceId: req.headers['x-device-id'] || null,
      });

      res.clearCookie('mfaChallenge', { path: '/' });
      const refreshMaxAge = env.JWT_REFRESH_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000;
      res.cookie('refreshToken', result.refreshToken, getCookieOptions(refreshMaxAge));

      await recordAuditLog({
        actor: result.user,
        action: 'auth.mfa_verify',
        entityType: 'user',
        entityId: result.user.id,
        req,
      });

      return sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          user: result.user,
          requiresMfa: false,
          mfaVerified: true,
        },
        'MFA verification successful'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Refresh access token via rotating httpOnly refresh cookie
   * Route: POST /api/v1/auth/refresh
   */
  async refresh(req, res, next) {
    try {
      const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      const result = await authService.refresh(rawRefreshToken, {
        deviceId: req.headers['x-device-id'] || null,
      });

      const refreshMaxAge = env.JWT_REFRESH_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000;
      res.cookie('refreshToken', result.refreshToken, getCookieOptions(refreshMaxAge));

      return sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          user: result.user,
        },
        'Token refreshed successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Logout & revoke refresh token
   * Route: POST /api/v1/auth/logout
   */
  async logout(req, res, next) {
    try {
      const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      await authService.logout(rawRefreshToken);

      res.clearCookie('refreshToken', { path: '/' });
      res.clearCookie('mfaChallenge', { path: '/' });

      return sendSuccess(res, { loggedOut: true }, 'Logged out successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Request password reset link
   * Route: POST /api/v1/auth/forgot-password
   */
  async forgotPassword(req, res, next) {
    try {
      const result = await authService.forgotPassword({ email: req.body.email });
      return sendSuccess(
        res,
        result,
        'If an account exists for that email, a password reset link has been sent.'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reset password using reset token
   * Route: POST /api/v1/auth/reset-password
   */
  async resetPassword(req, res, next) {
    try {
      const result = await authService.resetPassword(req.body);
      return sendSuccess(res, result, 'Password has been reset successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
export { AuthController };
