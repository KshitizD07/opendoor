import { useEffect } from 'react';
import { emitSocketEvent, registerSocketListener } from '@/lib/socket';
import { SOCKET_EVENTS } from '@/lib/constants';

/**
 * Subscribes to a Socket.io event for the lifetime of the component.
 * Automatically unsubscribes on unmount.
 */
export default function useSocket(event, handler) {
  useEffect(() => {
    if (!event || !handler) return undefined;
    return registerSocketListener(event, handler);
  }, [event, handler]);
}

/**
 * Subscribe to a live hostel/floor bed grid room via Socket.io.
 */
export function useGridRoomSubscription(hostelId, floorId) {
  useEffect(() => {
    if (!hostelId || !floorId) return undefined;
    emitSocketEvent(SOCKET_EVENTS.GRID_SUBSCRIBE, { hostelId, floorId });
    return () => {
      emitSocketEvent(SOCKET_EVENTS.GRID_UNSUBSCRIBE, { hostelId, floorId });
    };
  }, [hostelId, floorId]);
}
