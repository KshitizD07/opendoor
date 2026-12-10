/**
 * Backend Authentication Module (server/auth.js)
 *
 * Implements and exports backend authentication services, controllers, routes,
 * repositories, schemas, and token helpers for the Opendoor platform.
 */

import authRoutes from './src/modules/auth/auth.routes.js';
import { authController, AuthController } from './src/modules/auth/auth.controller.js';
import { authService, AuthService, sanitizeUser } from './src/modules/auth/auth.service.js';
import { authRepository, AuthRepository } from './src/modules/auth/auth.repository.js';
import { loginSchema, registerSchema } from './src/modules/auth/auth.schema.js';
import {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiry,
} from './src/utils/token.js';
import { hashPassword, verifyPassword } from './src/utils/password.js';
import { authenticate } from './src/middleware/authenticate.js';

// Default export is the express auth router
export default authRoutes;

// Named exports for modular backend authentication access
export {
  authRoutes,
  authController,
  AuthController,
  authService,
  AuthService,
  authRepository,
  AuthRepository,
  loginSchema,
  registerSchema,
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiry,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  authenticate,
};
