import { useEffect, useState } from "react";
import {
  isSocketConnected,
  onSocketConnectionChange,
  onSocketEvent,
} from "../services/socket.service.js";

/**
 * Subscribe to a Socket.IO event with automatic cleanup on unmount.
 * Persists across lazy-loaded mounts and socket reconnections.
 */
export const useSocketEvent = (event, handler) => {
  const [connected, setConnected] = useState(() => isSocketConnected());

  useEffect(() => {
    return onSocketConnectionChange(setConnected);
  }, []);

  useEffect(() => {
    if (!event || typeof handler !== "function") return undefined;
    return onSocketEvent(event, handler);
  }, [event, handler]);

  return { connected };
};

export const useSocketStatus = () => {
  const [connected, setConnected] = useState(() => isSocketConnected());

  useEffect(() => {
    return onSocketConnectionChange(setConnected);
  }, []);

  return connected;
};

export default useSocketEvent;
