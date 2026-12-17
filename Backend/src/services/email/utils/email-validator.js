const EMAIL_ADDRESS_REGEX =
  /^[^\s@<>()[\]\,;:\s@"]+@[^\s@<>()[\]\,;:\s@"]+\.[^\s@<>()[\]\,;:\s@"]{2,}$/;
const HEADER_INJECTION_REGEX = /[\r\n]/;

export const isValidEmailAddress = (email) => {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (
    !trimmed ||
    trimmed.length > 254 ||
    HEADER_INJECTION_REGEX.test(trimmed)
  ) {
    return false;
  }
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0 || atIndex > 64) return false;
  return EMAIL_ADDRESS_REGEX.test(trimmed);
};

export const validateRecipients = (
  to,
  { required = true, fieldLabel = "Recipient" } = {},
) => {
  if (!to || (Array.isArray(to) && to.length === 0)) {
    if (!required) {
      return { valid: true, recipients: [], error: null };
    }
    return {
      valid: false,
      recipients: [],
      error:
        fieldLabel === "Recipient"
          ? "Recipient email (to) is required."
          : `${fieldLabel} email is required.`,
    };
  }

  const list = Array.isArray(to) ? to : [to];
  const seen = new Set();
  const normalized = [];

  for (const item of list) {
    if (typeof item !== "string" || !item.trim()) {
      return {
        valid: false,
        recipients: [],
        error: `${fieldLabel} email address must be a non-empty string.`,
      };
    }
    const clean = item.trim().toLowerCase();
    if (!isValidEmailAddress(clean)) {
      return {
        valid: false,
        recipients: [],
        error: `Invalid ${fieldLabel.toLowerCase()} email address: ${clean}`,
      };
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }

  return {
    valid: true,
    recipients: normalized,
    error: null,
  };
};

export const sanitizeDisplayName = (name, fallback = "ZYRA") => {
  const cleaned = String(name || fallback)
    .replace(/[\r\n"]/g, "")
    .trim();
  return cleaned || fallback;
};

export const validateEmailPayload = ({
  to,
  cc,
  bcc,
  subject,
  html,
  text,
  replyTo,
} = {}) => {
  const recipientCheck = validateRecipients(to, {
    required: true,
    fieldLabel: "Recipient",
  });
  if (!recipientCheck.valid) {
    return { valid: false, error: recipientCheck.error, normalized: null };
  }

  const ccCheck = validateRecipients(cc, { required: false, fieldLabel: "CC" });
  if (!ccCheck.valid) {
    return { valid: false, error: ccCheck.error, normalized: null };
  }

  const bccCheck = validateRecipients(bcc, {
    required: false,
    fieldLabel: "BCC",
  });
  if (!bccCheck.valid) {
    return { valid: false, error: bccCheck.error, normalized: null };
  }

  if (typeof subject !== "string" || !subject.trim()) {
    return {
      valid: false,
      error: "Email subject is required.",
      normalized: null,
    };
  }

  if (HEADER_INJECTION_REGEX.test(subject)) {
    return {
      valid: false,
      error: "Email subject contains invalid newline characters.",
      normalized: null,
    };
  }

  const hasHtml = typeof html === "string" && html.trim().length > 0;
  const hasText = typeof text === "string" && text.trim().length > 0;

  if (!hasHtml && !hasText) {
    return {
      valid: false,
      error: "Email content (html or text) is required.",
      normalized: null,
    };
  }

  let normalizedReplyTo;
  if (
    replyTo !== undefined &&
    replyTo !== null &&
    String(replyTo).trim() !== ""
  ) {
    const cleanReplyTo = String(replyTo).trim().toLowerCase();
    if (!isValidEmailAddress(cleanReplyTo)) {
      return {
        valid: false,
        error: `Invalid Reply-To email address: ${cleanReplyTo}`,
        normalized: null,
      };
    }
    normalizedReplyTo = cleanReplyTo;
  }

  const formatAddressList = (list) =>
    list.length === 0 ? undefined : list.length === 1 ? list[0] : list;

  return {
    valid: true,
    error: null,
    normalized: {
      to: formatAddressList(recipientCheck.recipients),
      cc: formatAddressList(ccCheck.recipients),
      bcc: formatAddressList(bccCheck.recipients),
      subject: subject.trim(),
      html: hasHtml ? html : undefined,
      text: hasText ? text : undefined,
      replyTo: normalizedReplyTo,
    },
  };
};

export default {
  isValidEmailAddress,
  validateRecipients,
  sanitizeDisplayName,
  validateEmailPayload,
};
