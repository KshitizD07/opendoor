import { io } from 'socket.io-client';

let _socket = null;
const _localListeners = new Map();

/**
 * Initialize a real Socket.io connection authenticated with the JWT access token.
 * Falls back gracefully without throwing when offline or in demo mode.
 */
export function initSocket(accessToken) {
  if (!accessToken) return null;
  if (_socket?.connected) return _socket;

  if (_socket) {
    _socket.disconnect();
    _socket = null;
  }

  const baseUrl = import.meta.env?.VITE_SOCKET_URL || import.meta.env?.VITE_API_URL || undefined;

  _socket = io(baseUrl, {
    path: '/socket.io',
    auth: { token: accessToken },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 1500,
  });

  // Re-attach any listeners registered before socket connection completed
  for (const [event, handlers] of _localListeners.entries()) {
    for (const fn of handlers) {
      _socket.on(event, fn);
    }
  }

  return _socket;
}

export function getSocket() {
  return _socket;
}

export function registerSocketListener(event, handler) {
  if (!event || !handler) return () => {};
  if (!_localListeners.has(event)) _localListeners.set(event, new Set());
  _localListeners.get(event).add(handler);
  _socket?.on(event, handler);

  return () => {
    _localListeners.get(event)?.delete(handler);
    _socket?.off(event, handler);
  };
}

export function emitSocketEvent(event, payload) {
  if (_socket?.connected) {
    _socket.emit(event, payload);
  }
}

export function disconnectSocket() {
  if (_socket) {
    _socket.disconnect();
    _socket = null;
  }
}
