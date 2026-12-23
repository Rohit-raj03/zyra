import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import config from "../config/config.js";

const CALENDAR_EVENTS_BASE = "https://www.googleapis.com/calendar/v3/calendars";

export const getGoogleErrorStatus = (err) =>
  Number(err?.response?.status || err?.code || err?.statusCode || 0);

export const isInvalidGrantError = (err) => {
  const rawError = String(
    err?.response?.data?.error || err?.errors?.[0]?.reason || ""
  ).toLowerCase();
  const rawMsg = String(err?.message || "").toLowerCase();
  return (
    rawError === "invalid_grant" ||
    rawMsg.includes("invalid_grant") ||
    rawMsg.includes("token has been expired or revoked")
  );
};

export const isGoogleNotFoundError = (err) => {
  const status = getGoogleErrorStatus(err);
  return status === 404 || status === 410;
};

function createCalendarOAuthClient(refreshToken) {
  const clientId = config.GOOGLE_CLIENT_ID;
  const clientSecret = config.GOOGLE_CLIENT_SECRET;
  const token = refreshToken || config.GOOGLE_CALENDAR_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !token) {
    const err = new Error(
      "Google Calendar is not connected. Please connect it in Settings."
    );
    err.statusCode = 403;
    err.code = "CALENDAR_NOT_CONNECTED";
    throw err;
  }

  const client = new OAuth2Client(clientId, clientSecret, config.GOOGLE_CALLBACK_URL);
  client.setCredentials({ refresh_token: token });
  return client;
}

function normalizeCalendarError(err, fallbackMessage) {
  if (err?.code === "CALENDAR_NOT_CONNECTED") return err;
  if (isInvalidGrantError(err)) {
    const normalized = new Error(
      "Google Calendar connection expired or was revoked. Please reconnect in Settings."
    );
    normalized.statusCode = 403;
    normalized.code = "CALENDAR_NOT_CONNECTED";
    normalized.isInvalidGrant = true;
    return normalized;
  }

  const status = getGoogleErrorStatus(err);
  const normalized = new Error(fallbackMessage);
  normalized.statusCode = status === 401 ? 403 : 502;
  normalized.code = status === 401 ? "CALENDAR_NOT_CONNECTED" : "GOOGLE_API_ERROR";
  if (status === 401) normalized.isInvalidGrant = true;
  return normalized;
}

function deduplicateAttendees(attendees = []) {
  const seen = new Set();
  const result = [];
  for (const a of attendees || []) {
    const email = String(a?.email || "").trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    result.push({ email });
  }
  return result;
}

/**
 * Create a Google Calendar event with an auto-generated Google Meet conference link.
 * For instant direct calls, pass sendUpdates: "none" and attendees: [].
 */
export const createMeetEvent = async ({
  summary,
  description = "",
  startDateTime,
  endDateTime,
  timeZone = "Asia/Kolkata",
  attendees = [],
  sendUpdates = "all",
  refreshToken = null,
}) => {
  const client = createCalendarOAuthClient(refreshToken);
  const calendarId = encodeURIComponent(config.GOOGLE_CALENDAR_ID || "primary");
  const safeSendUpdates = sendUpdates === "none" ? "none" : "all";
  const url = `${CALENDAR_EVENTS_BASE}/${calendarId}/events?conferenceDataVersion=1&sendUpdates=${safeSendUpdates}`;

  const dedupedAttendees =
    safeSendUpdates === "none" ? [] : deduplicateAttendees(attendees);

  const requestBody = {
    summary,
    description,
    start: { dateTime: startDateTime, timeZone },
    end: { dateTime: endDateTime, timeZone },
    ...(dedupedAttendees.length > 0 ? { attendees: dedupedAttendees } : {}),
    conferenceData: {
      createRequest: {
        requestId: `zyra-${crypto.randomUUID()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    },
  };

  try {
    const response = await client.request({
      url,
      method: "POST",
      data: requestBody,
    });

    const data = response?.data || {};
    const hangoutLink =
      data.hangoutLink ||
      data.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")
        ?.uri ||
      "";

    if (!hangoutLink) {
      const err = new Error(
        "Google Calendar did not return a Google Meet link."
      );
      err.statusCode = 502;
      err.code = "GOOGLE_API_ERROR";
      throw err;
    }

    return {
      id: data.id || null,
      hangoutLink,
      htmlLink: data.htmlLink || "",
    };
  } catch (err) {
    throw normalizeCalendarError(
      err,
      "Failed to create Google Meet event via Google Calendar."
    );
  }
};

/**
 * Update an existing Google Calendar event by ID.
 */
export const updateCalendarEvent = async ({
  googleEventId,
  summary,
  description = "",
  startDateTime,
  endDateTime,
  timeZone = "Asia/Kolkata",
  attendees = [],
  sendUpdates = "all",
  refreshToken = null,
}) => {
  if (!googleEventId) return null;
  const client = createCalendarOAuthClient(refreshToken);
  const calendarId = encodeURIComponent(config.GOOGLE_CALENDAR_ID || "primary");
  const safeSendUpdates = sendUpdates === "none" ? "none" : "all";
  const url = `${CALENDAR_EVENTS_BASE}/${calendarId}/events/${encodeURIComponent(googleEventId)}?sendUpdates=${safeSendUpdates}`;

  const dedupedAttendees = deduplicateAttendees(attendees);
  const requestBody = {
    summary,
    description,
    start: { dateTime: startDateTime, timeZone },
    end: { dateTime: endDateTime, timeZone },
    ...(dedupedAttendees.length > 0 ? { attendees: dedupedAttendees } : {}),
  };

  try {
    const response = await client.request({
      url,
      method: "PATCH",
      data: requestBody,
    });
    return response?.data || null;
  } catch (err) {
    if (isGoogleNotFoundError(err)) {
      return { notFound: true };
    }
    throw normalizeCalendarError(
      err,
      "Failed to update event in Google Calendar."
    );
  }
};

/**
 * Remove the Google Meet conference link from a Calendar event while keeping the event history.
 * Uses sendUpdates=none so attendees aren't spammed when a meeting expires.
 */
export const removeCalendarEventMeetLink = async ({
  googleEventId,
  description = "This meeting has ended.",
  refreshToken = null,
}) => {
  if (!googleEventId) return { removed: true };
  const client = createCalendarOAuthClient(refreshToken);
  const calendarId = encodeURIComponent(config.GOOGLE_CALENDAR_ID || "primary");
  const url = `${CALENDAR_EVENTS_BASE}/${calendarId}/events/${encodeURIComponent(
    googleEventId
  )}?conferenceDataVersion=1&sendUpdates=none`;

  try {
    await client.request({
      url,
      method: "PATCH",
      data: {
        conferenceData: null,
        description,
      },
    });
    return { removed: true };
  } catch (err) {
    if (isGoogleNotFoundError(err)) {
      return { removed: true, notFound: true };
    }
    throw normalizeCalendarError(
      err,
      "Failed to remove Meet link from expired Google Calendar event."
    );
  }
};

/**
 * Delete a Google Calendar event by ID. Gracefully treats 404/410 as already removed.
 */
export const deleteCalendarEvent = async (
  googleEventId,
  refreshToken = null,
  { sendUpdates = "all" } = {}
) => {
  if (!googleEventId) return { deleted: true };
  const client = createCalendarOAuthClient(refreshToken);
  const calendarId = encodeURIComponent(config.GOOGLE_CALENDAR_ID || "primary");
  const safeSendUpdates = sendUpdates === "none" ? "none" : "all";
  const url = `${CALENDAR_EVENTS_BASE}/${calendarId}/events/${encodeURIComponent(googleEventId)}?sendUpdates=${safeSendUpdates}`;

  try {
    await client.request({
      url,
      method: "DELETE",
    });
    return { deleted: true };
  } catch (err) {
    if (isGoogleNotFoundError(err)) {
      return { deleted: true, alreadyRemoved: true };
    }
    throw normalizeCalendarError(
      err,
      "Failed to delete event from Google Calendar."
    );
  }
};

export default {
  createMeetEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  isInvalidGrantError,
  isGoogleNotFoundError,
  getGoogleErrorStatus,
};
