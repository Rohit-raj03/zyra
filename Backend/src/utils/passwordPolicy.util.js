/**
 * Centralized password policy shared by every account-creation, reset, and
 * change-password flow so the rule is identical across the application.
 *
 * Policy: at least 8 characters, including at least one number or symbol.
 */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

const HAS_NUMBER_OR_SYMBOL = /(?:\d|[^A-Za-z0-9\s])/;

/**
 * Returns a human-readable validation error, or null when the password is valid.
 * @param {string} password
 * @returns {string|null}
 */
export const getPasswordStrengthError = (password) => {
  if (typeof password !== "string" || !password.trim()) {
    return "Password is required";
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`;
  }

  if (!HAS_NUMBER_OR_SYMBOL.test(password)) {
    return "Password must include at least one number or symbol";
  }

  return null;
};

export default getPasswordStrengthError;
