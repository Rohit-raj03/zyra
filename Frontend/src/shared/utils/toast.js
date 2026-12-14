import { getToastBridge } from '../context/ToastContext.jsx';

/**
 * Extracts a human-friendly error message from any error shape.
 * Returns the meaningful server error message if available, otherwise fallback.
 */
export const extractErrorMessage = (err, fallback = 'Something went wrong.') => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.response?.data?.error) return err.response.data.error;
  if (err.data?.message) return err.data.message;
  if (err.message && err.message !== 'Network Error' && !err.message.includes('unexpected')) {
    return err.message;
  }
  return fallback;
};

const callBridge = (method, ...args) => {
  const bridge = getToastBridge();
  if (!bridge || typeof bridge[method] !== 'function') return undefined;
  return bridge[method](...args);
};

/**
 * ZYRA Unified Toast Notification Utility
 * Bridges imperative toast calls directly to the global ToastProvider.
 */
export const showToast = {
  // Generic primitives
  success: (message, options) => callBridge('success', message, options),
  error: (err, fallback = 'Something went wrong.', options) => {
    return callBridge('failed', extractErrorMessage(err, fallback), options);
  },
  loading: (message, options) => callBridge('pending', message, options),
  dismiss: (id) => callBridge('dismiss', id),

  // Promise toast with loading -> success / error transitions
  promise: (promise, messages = {}) => {
    const id = callBridge('pending', messages.loading || 'Loading...');
    if (!promise || typeof promise.then !== 'function') return promise;

    return promise.then(
      (result) => {
        if (id) {
          callBridge('update', id, {
            variant: 'success',
            message: messages.success || 'Success!',
          });
        }
        return result;
      },
      (err) => {
        if (id) {
          callBridge('update', id, {
            variant: 'failed',
            message: extractErrorMessage(err, messages.error || 'Something went wrong.'),
          });
        }
        throw err;
      }
    );
  },

  // Authentication Notifications
  auth: {
    loginSuccess: () => callBridge('success', 'Welcome back!'),
    loginError: (err) => {
      const msg = extractErrorMessage(err, 'Invalid email or password.');
      return callBridge('failed', msg === 'Login failed' ? 'Invalid email or password.' : msg);
    },
    registerSuccess: () => callBridge('success', 'Account created successfully.'),
    registerError: (err) => callBridge('failed', extractErrorMessage(err, 'Something went wrong.')),
    logoutSuccess: () => callBridge('success', 'Logged out successfully.'),
  },

  // Task Notifications
  tasks: {
    created: () => callBridge('success', 'Task created.'),
    updated: () => callBridge('success', 'Task updated.'),
    deleted: () => callBridge('success', 'Task deleted.'),
    deleteFailed: (err) => callBridge('failed', extractErrorMessage(err, 'Failed to delete task.')),
    error: (err) => callBridge('failed', extractErrorMessage(err, 'Something went wrong.')),
  },

  // Attachment Notifications
  attachments: {
    uploadStarted: (count = 1) =>
      callBridge('pending', `Uploading ${count} attachment${count > 1 ? 's' : ''}...`, {
        id: 'upload-attachment-toast',
      }),
    uploadCompleted: (count = 1) => {
      const msg = `${count} attachment${count > 1 ? 's' : ''} uploaded.`;
      return callBridge('update', 'upload-attachment-toast', {
        variant: 'success',
        message: msg,
      });
    },
    uploadFailed: (err) => {
      return callBridge('update', 'upload-attachment-toast', {
        variant: 'failed',
        message: extractErrorMessage(err, 'Failed to upload attachment.'),
      });
    },
    removed: () => callBridge('success', 'Attachment removed.'),
    removeFailed: (err) =>
      callBridge('failed', extractErrorMessage(err, 'Failed to remove attachment.')),
  },

  // Project Notifications
  projects: {
    created: () => callBridge('success', 'Project created.'),
    updated: () => callBridge('success', 'Project updated.'),
    deleted: () => callBridge('success', 'Project deleted.'),
    deleteFailed: (err) => callBridge('failed', extractErrorMessage(err, 'Failed to delete project.')),
    error: (err) => callBridge('failed', extractErrorMessage(err, 'Something went wrong.')),
  },

  // Server error fallback
  serverError: (err) => callBridge('failed', extractErrorMessage(err, 'Something went wrong.')),
};

export const toast = {
  success: (message, options) => callBridge('success', message, options),
  error: (message, options) => callBridge('failed', message, options),
  failed: (message, options) => callBridge('failed', message, options),
  pending: (message, options) => callBridge('pending', message, options),
  loading: (message, options) => callBridge('pending', message, options),
  warning: (message, options) => callBridge('warning', message, options),
  retry: (message, options) => callBridge('retry', message, options),
  update: (id, updates) => callBridge('update', id, updates),
  dismiss: (id) => callBridge('dismiss', id),
};

export default showToast;
