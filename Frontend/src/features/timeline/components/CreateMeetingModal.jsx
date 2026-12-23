import React, { useState, useEffect } from "react";
import { Copy, Plug } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { TimePicker } from "../../../shared/components/ui/TimePicker.jsx";
import { integrationService } from "../../settings/services/integration.service.js";
import {
  DEFAULT_TIMEZONE,
  normalizeTimezone,
} from "../../../shared/constants/timezones.js";
import { toISODate } from "../utils/timelineDateUtils.js";
import { showToast } from "../../../shared/utils/toast.js";

const FIELD_CLASS =
  "w-full h-11 px-3.5 text-sm font-medium text-slate-800 bg-white border border-slate-200/90 rounded-xl transition-colors placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15";

const LABEL_CLASS = "block text-xs font-semibold text-slate-700 mb-1.5";

function addMinutesToTime(hhmm, deltaMins = 30) {
  if (!hhmm || !hhmm.includes(":")) return "11:30";
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return "11:30";
  const total = Math.min(23 * 60 + 59, h * 60 + m + deltaMins);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

/**
 * Feature Component: CreateMeetingModal
 * Layer: features/timeline/components/
 * Responsibility: Minimalist modal to create or edit a Google Meet event synced
 * with Google Calendar and the Timeline grid.
 */
export const CreateMeetingModal = ({
  isOpen,
  onClose,
  onSubmit,
  defaultDate = new Date(),
  userTimezone = DEFAULT_TIMEZONE,
  initialMeeting = null,
}) => {
  const isEditMode = Boolean(initialMeeting);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => toISODate(defaultDate));
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("11:30");
  const [submitting, setSubmitting] = useState(false);
  const [showCalendarRequiredPopup, setShowCalendarRequiredPopup] = useState(false);

  const browserTimezone =
    (typeof Intl !== "undefined" &&
      Intl.DateTimeFormat?.().resolvedOptions?.().timeZone) ||
    DEFAULT_TIMEZONE;
  const normalizedUserTimezone = normalizeTimezone(userTimezone);
  const normalizedInitialTimezone = normalizeTimezone(initialMeeting?.timezone);
  const effectiveTimezone =
    normalizedInitialTimezone ||
    (normalizedUserTimezone && normalizedUserTimezone.toUpperCase() !== "UTC"
      ? normalizedUserTimezone
      : browserTimezone);

  useEffect(() => {
    if (!isOpen) return;
    if (initialMeeting) {
      setTitle(initialMeeting.title || "");
      setDate(initialMeeting.date || toISODate(defaultDate));
      setStartTime(initialMeeting.startTime || "11:00");
      setEndTime(initialMeeting.endTime || "11:30");
    } else {
      setTitle("");
      setDate(toISODate(defaultDate));
      setStartTime("11:00");
      setEndTime("11:30");
    }
  }, [isOpen, initialMeeting, defaultDate]);

  const isTimeRangeInvalid = Boolean(startTime && endTime && endTime <= startTime);

  const handleStartTimeChange = (nextStart) => {
    setStartTime(nextStart);
    if (nextStart && (!endTime || endTime <= nextStart)) {
      setEndTime(addMinutesToTime(nextStart, 30));
    }
  };

  const handleCopyLink = async () => {
    if (!initialMeeting?.meetLink) return;
    try {
      await navigator.clipboard.writeText(initialMeeting.meetLink);
      showToast.success("Google Meet link copied!");
    } catch {
      showToast.error("Could not copy Meet link.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim()) {
      showToast.error("Please enter a meeting title.");
      return;
    }
    if (endTime <= startTime) {
      showToast.error("End time must be after start time.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit?.({
        title: title.trim(),
        description: initialMeeting?.description || "",
        projectId:
          initialMeeting?.projectId?.id ||
          initialMeeting?.projectId?._id ||
          initialMeeting?.projectId ||
          null,
        date,
        startTime,
        endTime,
        timezone: effectiveTimezone,
        notifyAllMembers: initialMeeting ? Boolean(initialMeeting.notifyAllMembers) : true,
        attendeeIds: [],
      });
      setTitle("");
      onClose?.();
    } catch (err) {
      const errorCode = err?.code || err?.data?.code;
      if (errorCode === "CALENDAR_NOT_CONNECTED") {
        setShowCalendarRequiredPopup(true);
        return;
      }
      showToast.error(err, "Failed to create Google Meet link.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnectGoogleCalendar = () => {
    setShowCalendarRequiredPopup(false);
    window.location.href = integrationService.getGoogleCalendarConnectUrl();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="max-w-lg"
        bodyClassName="p-4 sm:p-6 overflow-visible"
        title={
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-light border border-primary/20 flex items-center justify-center shrink-0">
              <img
                src="/Google_Meet_icon.svg"
                alt="Google Meet"
                className="w-5 h-5"
              />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                {isEditMode ? "Edit Meeting Link" : "Create Meeting Link"}
              </h2>
              <p className="text-xs text-slate-500 font-normal mt-0.5">
                {isEditMode
                  ? "Update details & sync with Google Calendar"
                  : "Auto-generates Google Meet link & adds to timeline"}
              </p>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="meet-title" className={LABEL_CLASS}>
              Meeting Title
            </label>
            <input
              id="meet-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sprint Sync — Zyra UI"
              className={FIELD_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="meet-date" className={LABEL_CLASS}>
                Date
              </label>
              <div className="relative">
                <input
                  id="meet-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${FIELD_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="meet-start" className={LABEL_CLASS}>
                Start Time
              </label>
              <TimePicker
                id="meet-start"
                value={startTime}
                onChange={handleStartTimeChange}
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="meet-end" className={LABEL_CLASS}>
                End Time
              </label>
              <TimePicker
                id="meet-end"
                value={endTime}
                minTime={startTime}
                onChange={setEndTime}
                invalid={isTimeRangeInvalid}
                disabled={submitting}
              />
            </div>
          </div>

          {isTimeRangeInvalid && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 -mt-3"
            >
              End time must be after start time.
            </p>
          )}

          {isEditMode && initialMeeting?.meetLink && (
            <div>
              <label className={LABEL_CLASS}>Google Meet Link</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={initialMeeting.meetLink}
                  className={`${FIELD_CLASS} bg-slate-50 text-slate-600 flex-1`}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  leftIcon={Copy}
                  onClick={handleCopyLink}
                  className="h-11 shrink-0"
                >
                  Copy
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <Button type="button" variant="ghost" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              disabled={submitting || isTimeRangeInvalid}
              className="h-10 px-4 rounded-lg font-semibold disabled:opacity-50"
            >
              {isEditMode ? "Save Changes" : "Create & Add to Timeline"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showCalendarRequiredPopup}
        onClose={() => setShowCalendarRequiredPopup(false)}
        maxWidth="max-w-md"
        title="Google Calendar is not connected"
        subtitle="Connect your account to schedule meetings"
        icon={
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center">
            <Plug size={18} aria-hidden="true" />
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Google Calendar is not connected for your account. Connect it to
            automatically generate Google Meet links and sync meetings.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setShowCalendarRequiredPopup(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              leftIcon={Plug}
              onClick={handleConnectGoogleCalendar}
            >
              Connect Google Calendar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default CreateMeetingModal;
