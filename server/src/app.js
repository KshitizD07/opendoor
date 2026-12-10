import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import env from './config/env.js';
import AppError from './utils/AppError.js';
import { sendSuccess } from './utils/response.js';
import errorHandler from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import { hostelsRouter, bedsRouter } from './modules/hostels/hostels.routes.js';
import { bookingRoundsRouter, bookingsRouter, wardenBookingsRouter } from './modules/bookings/bookings.routes.js';
import { gatepassRouter, gatepassRulesRouter, wardenAlertPrefsRouter } from './modules/gatepass/gatepass.routes.js';
import { guardRouter } from './modules/scans/scans.routes.js';
import { paymentsRouter, webhooksRouter } from './modules/payments/payments.routes.js';
import { duesRouter } from './modules/dues/dues.routes.js';
import { conversationsRouter } from './modules/messaging/messaging.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

const app = express();

// Security HTTP headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Logging
if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Raw body capture for Razorpay webhooks before JSON parsing
app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '2mb' }), (req, res, next) => {
  if (Buffer.isBuffer(req.body)) {
    req.rawBody = req.body;
  }
  next();
}, webhooksRouter);

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Base API Router
const apiRouter = express.Router();

// Health check endpoint
apiRouter.get('/health', (req, res) => {
  return sendSuccess(res, {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    env: env.NODE_ENV,
    uptime: `${Math.floor(process.uptime())}s`,
  }, 'Opendoor API is running');
});

// Ping endpoint
apiRouter.get('/ping', (req, res) => {
  return sendSuccess(res, {
    pong: true,
    timestamp: new Date().toISOString(),
  }, 'Pong');
});

// Domain Module Routes
apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', usersRoutes);
apiRouter.use('/notifications', notificationsRoutes);
apiRouter.use('/hostels', hostelsRouter);
apiRouter.use('/beds', bedsRouter);
apiRouter.use('/booking-rounds', bookingRoundsRouter);
apiRouter.use('/bookings', bookingsRouter);
apiRouter.use('/warden', wardenBookingsRouter);
apiRouter.use('/warden', wardenAlertPrefsRouter);
apiRouter.use('/gatepasses', gatepassRouter);
apiRouter.use('/gatepass-rules', gatepassRulesRouter);
apiRouter.use('/guard', guardRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/dues', duesRouter);
apiRouter.use('/conversations', conversationsRouter);
apiRouter.use('/admin', adminRouter);

// Mount /api/v1 prefix
app.use('/api/v1', apiRouter);

// Root route
app.get('/', (req, res) => {
  return sendSuccess(res, {
    project: 'Opendoor Hostel Management & GatePass API',
    version: '1.0.0',
    docs: '/api/v1/health',
  });
});

// 404 Handler
app.use('*', (req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

// Global Error Handler Middleware
app.use(errorHandler);

export default app;
