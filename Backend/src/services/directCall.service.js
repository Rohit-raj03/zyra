import crypto from "node:crypto";
import { ROOMS, SOCKET_EVENTS } from "../socket/socket.events.js";

export const DIRECT_CALL_TIMEOUT_MS = 20_000;

const activeCalls = new Map(); // callId -> { callId, callerId, calleeId, meetLink, status, timeoutHandle }

function clearCallTimer(call) {
  if (call?.timeoutHandle) {
    clearTimeout(call.timeoutHandle);
    call.timeoutHandle = null;
  }
}

export function createActiveCall({
  callerId,
  calleeId,
  meetLink,
  io,
  timeoutMs = DIRECT_CALL_TIMEOUT_MS,
}) {
  const callId = crypto.randomUUID();
  const entry = {
    callId,
    callerId: String(callerId),
    calleeId: String(calleeId),
    meetLink,
    status: "ringing",
    createdAt: Date.now(),
    timeoutHandle: null,
  };

  entry.timeoutHandle = setTimeout(() => {
    const current = activeCalls.get(callId);
    if (!current || current.status !== "ringing") return;
    current.status = "missed";
    activeCalls.delete(callId);
    if (io) {
      io.to(ROOMS.user(current.callerId)).emit(SOCKET_EVENTS.CALL_MISSED, {
        callId,
        calleeId: current.calleeId,
      });
      io.to(ROOMS.user(current.calleeId)).emit(SOCKET_EVENTS.CALL_MISSED, {
        callId,
        callerId: current.callerId,
      });
    }
  }, timeoutMs);

  if (typeof entry.timeoutHandle.unref === "function") {
    entry.timeoutHandle.unref();
  }

  activeCalls.set(callId, entry);
  return entry;
}

export function resolveCallAction({ callId, actorUserId, action, io }) {
  const call = activeCalls.get(String(callId || ""));
  if (!call || call.status !== "ringing") {
    return { ok: false, error: "Call not found or already ended" };
  }

  const actor = String(actorUserId || "");
  if (action === "accept" || action === "decline") {
    if (actor !== call.calleeId) {
      return { ok: false, error: "Only the callee can accept or decline this call" };
    }
  } else if (action === "cancel") {
    if (actor !== call.callerId) {
      return { ok: false, error: "Only the caller can cancel this call" };
    }
  } else {
    return { ok: false, error: "Unknown call action" };
  }

  clearCallTimer(call);
  call.status = action === "accept" ? "accepted" : action === "decline" ? "declined" : "cancelled";
  activeCalls.delete(call.callId);

  if (io) {
    if (action === "accept") {
      io.to(ROOMS.user(call.callerId)).emit(SOCKET_EVENTS.CALL_ACCEPT, {
        callId: call.callId,
        calleeId: call.calleeId,
        meetLink: call.meetLink,
      });
    } else if (action === "decline") {
      io.to(ROOMS.user(call.callerId)).emit(SOCKET_EVENTS.CALL_DECLINE, {
        callId: call.callId,
        calleeId: call.calleeId,
      });
    } else if (action === "cancel") {
      io.to(ROOMS.user(call.calleeId)).emit(SOCKET_EVENTS.CALL_CANCEL, {
        callId: call.callId,
        callerId: call.callerId,
      });
    }
  }

  return { ok: true, status: call.status, callId: call.callId };
}

export function getActiveCall(callId) {
  return activeCalls.get(String(callId || "")) || null;
}

export function isUserConnectedToSocket(io, userId) {
  if (!io?.sockets?.adapter?.rooms) return false;
  const room = io.sockets.adapter.rooms.get(ROOMS.user(userId));
  return Boolean(room && room.size > 0);
}

export default {
  DIRECT_CALL_TIMEOUT_MS,
  createActiveCall,
  resolveCallAction,
  getActiveCall,
  isUserConnectedToSocket,
};
