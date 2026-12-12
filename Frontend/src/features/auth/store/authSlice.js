import { createSlice } from '@reduxjs/toolkit';
import { clearClientAuthStorage } from '../../../shared/api/sessionEvents.js';

const LEGACY_AUTH_STORAGE_KEYS = [
  'auth_token',
  'auth_refresh_token',
  'auth_user',
];

// Credentials now live exclusively in Redux memory + the backend HttpOnly
// refresh cookie. Purge any legacy keys persisted by older builds.
const purgeLegacyAuthStorage = () => {
  if (typeof window === 'undefined') return;

  for (const key of LEGACY_AUTH_STORAGE_KEYS) {
    try {
      window.localStorage?.removeItem(key);
    } catch {
      // Ignore storage access restrictions
    }
    try {
      window.sessionStorage?.removeItem(key);
    } catch {
      // Ignore storage access restrictions
    }
  }
};

purgeLegacyAuthStorage();

const initialState = {
  token: null,
  user: null,
  isAuthenticated: false,
  authChecked: false,
  loading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginStart(state) {
      state.loading = true;
      state.error = null;
    },
    loginSuccess(state, action) {
      state.loading = false;
      state.token = action.payload.token || action.payload.accessToken;
      const rawUser = action.payload.user;
      state.user = rawUser
        ? { ...rawUser, id: rawUser.id || rawUser._id }
        : null;
      state.isAuthenticated = Boolean(state.token && state.user);
      state.authChecked = true;
      state.error = null;
    },
    loginFailure(state, action) {
      state.loading = false;
      state.error = action.payload;
    },
    registerSuccess(state, action) {
      state.loading = false;
      const resolvedToken = action.payload?.token || action.payload?.accessToken || null;
      const rawUser = action.payload?.user;

      if (resolvedToken && rawUser) {
        state.token = resolvedToken;
        state.user = { ...rawUser, id: rawUser.id || rawUser._id };
        state.isAuthenticated = true;
        state.authChecked = true;
      } else {
        state.token = null;
        state.user = null;
        state.isAuthenticated = false;
        state.authChecked = true;
      }
      state.error = null;
    },
    updateUserProfile(state, action) {
      const updated = { ...state.user, ...action.payload };
      if (updated._id && !updated.id) updated.id = updated._id;
      state.user = updated;
    },
    clearError(state) {
      state.error = null;
    },
    setCredentials(state, action) {
      const accessToken = action.payload?.token || action.payload?.accessToken;
      if (accessToken) {
        state.token = accessToken;
      }
      if (action.payload?.user) {
        const rawUser = action.payload.user;
        state.user = { ...rawUser, id: rawUser.id || rawUser._id };
      }
      state.isAuthenticated = Boolean(state.token && state.user);
      state.authChecked = true;
    },
    setAuthChecked(state) {
      state.authChecked = true;
    },
    logout(state) {
      state.token = null;
      state.user = null;
      state.isAuthenticated = false;
      state.authChecked = true;
      state.loading = false;
      state.error = null;
      clearClientAuthStorage();
    },
  },
});

export const {
  loginStart,
  loginSuccess,
  loginFailure,
  registerSuccess,
  updateUserProfile,
  clearError,
  setCredentials,
  setAuthChecked,
  logout,
} = authSlice.actions;

export default authSlice.reducer;
