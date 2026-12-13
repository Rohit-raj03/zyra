const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HAS_NUMBER_OR_SYMBOL = /(?:\d|[^A-Za-z0-9\s])/;

// Keep in sync with Backend/src/utils/passwordPolicy.util.js
export const MIN_PASSWORD_LENGTH = 8;

export const validateEmailValue = (email) => {
  const cleanEmail = typeof email === "string" ? email.trim() : "";
  if (!cleanEmail) return "Email is required";
  if (!EMAIL_REGEX.test(cleanEmail)) return "Please enter a valid email address";
  return "";
};

/**
 * Shared password-strength rule for every "new password" flow
 * (register, reset, invitation acceptance, change password).
 * Returns an error string, or "" when valid.
 */
export const validatePasswordStrength = (password) => {
  if (typeof password !== "string" || !password) {
    return "Password is required";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }
  if (!HAS_NUMBER_OR_SYMBOL.test(password)) {
    return "Password must include at least one number or symbol";
  }
  return "";
};

export const validateLogin = (values) => {
  const errors = {};
  const emailErr = validateEmailValue(values.email);
  if (emailErr) errors.email = emailErr;

  // Login only requires a password; existing accounts may predate the
  // current strength policy and must still be able to sign in.
  if (!values.password) {
    errors.password = "Password is required";
  }
  return errors;
};

export const validateRegister = (values) => {
  const errors = validateLogin(values);
  if (!values.name || !values.name.trim()) {
    errors.name = "Full name is required";
  }
  const passwordErr = validatePasswordStrength(values.password);
  if (passwordErr) {
    errors.password = passwordErr;
  }
  return errors;
};

export const validatePasswordPair = ({ password, confirmPassword }) => {
  const errors = {};
  const passwordErr = validatePasswordStrength(password);
  if (passwordErr) {
    errors.password = passwordErr;
  }

  if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }
  return errors;
};

/**
 * Normalizes auth/OAuth errors and detects pending administrator approval state.
 */
export const parseAuthFormError = (err, fallbackMessage = "Authentication failed") => {
  const msg = err?.message || "";
  const lower = msg.toLowerCase();
  const isPending =
    err?.code === "PENDING_APPROVAL" ||
    lower.includes("pending") ||
    lower.includes("verification is pending") ||
    lower.includes("administrator approval");

  return {
    form: msg || fallbackMessage,
    isPending,
  };
};
