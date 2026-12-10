import { Server } from 'socket.io';
import env from '../config/env.js';
import { verifyAccessToken } from '../utils/token.js';
import { authRepository } from '../modules/auth/auth.repository.js';
import { getWardenActiveHostelIds } from '../middleware/authorize.js';
import { hostelsRepository } from '../modules/hostels/hostels.repository.js';
import { setSocketServer } from './events.js';
import logger from '../utils/logger.js';

/**
 * Initialize Socket.io Gateway with JWT authentication and role/hostel rooms.
 */
export function initSocketGateway(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!authToken) {
        return next(new Error('Authentication token missing'));
      }

      const decoded = verifyAccessToken(authToken);
      const user = await authRepository.findById(decoded.sub);
      if (!user || user.status === 'suspended' || user.status === 'departed') {
        return next(new Error('Account inactive or not found'));
      }
      if (user.tokenVersion && decoded.tokenVersion !== user.tokenVersion) {
        return next(new Error('Session invalidated'));
      }

      const hostelIds =
        user.role === 'warden' ? await getWardenActiveHostelIds(user.id) : [];

      socket.user = {
        ...user,
        hostelIds,
      };
      return next();
    } catch (err) {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);
    socket.join(`role:${user.role}`);

    if (user.role === 'warden') {
      for (const hid of user.hostelIds || []) {
        socket.join(`hostel:${hid}`);
      }
    }

    if (user.role === 'guard') {
      try {
        const hostels = await hostelsRepository.listHostels();
        for (const h of hostels) {
          socket.join(`guards:${h.id}`);
        }
      } catch {
        // non-fatal
      }
    }

    socket.on('grid:subscribe', ({ hostelId, floorId } = {}) => {
      if (!hostelId) return;
      socket.join(`grid:${hostelId}:all`);
      if (floorId) {
        socket.join(`grid:${hostelId}:${floorId}`);
      }
    });

    socket.on('grid:unsubscribe', ({ hostelId, floorId } = {}) => {
      if (!hostelId) return;
      socket.leave(`grid:${hostelId}:all`);
      if (floorId) {
        socket.leave(`grid:${hostelId}:${floorId}`);
      }
    });

    logger.debug(`Socket connected: user=${user.id} role=${user.role}`);
  });

  setSocketServer(io);
  return io;
}

export default initSocketGateway;
