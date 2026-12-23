import axios from "axios";
import { env } from "../../config/env.js";
import { store } from "../../app/store.js";
import { logout, setCredentials } from "../../features/auth/store/authSlice.js";
import {
  broadcastAuthEvent,
  clearClientAuthStorage,
  emitSessionReset,
} from "./sessionEvents.js";

const REQUEST_TIMEOUT_MS = 30000;

const AUTH_NO_REFRESH_ENDPOINTS = [
  "/auth/login",
  "/auth/google",
  "/auth/register",
  "/auth/refresh-token",
  "/auth/refresh",
  "/auth/logout",
  "/auth/forgot-password",
  "/auth/reset-password",
];

const axiosInstance = axios.create({
  baseURL: env.API_BASE_URL,
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    "X-Requested-With": "XMLHttpRequest",
  },
});

let refreshTokenPromise = null;
let isTerminatingSession = false;

const matchesAnyEndpoint = (url = "", endpoints = []) =>
  endpoints.some((endpoint) => url.includes(endpoint));

export const clearAxiosAuthHeader = () => {
  if (axiosInstance.defaults?.headers?.common) {
    delete axiosInstance.defaults.headers.common.Authorization;
    delete axiosInstance.defaults.headers.common.authorization;
  }
};

export const handleSessionTermination = ({ broadcast = false } = {}) => {
  if (isTerminatingSession) return;
  isTerminatingSession = true;

  try {
    const wasAuthenticated = Boolean(
      store.getState()?.auth?.isAuthenticated || store.getState()?.auth?.token
    );

    clearClientAuthStorage();
    clearAxiosAuthHeader();
    store.dispatch(logout());
    emitSessionReset();

    if (broadcast && wasAuthenticated) {
      broadcastAuthEvent("LOGOUT");
    }
  } catch (e) {
    console.error("Failed to clean up session on 401:", e);
  } finally {
    queueMicrotask(() => {
      isTerminatingSession = false;
    });
  }
};

/**
 * Single-flight refresh token exchange shared by both Axios 401 interceptor
 * and initial app hydration (`useAuth.checkAuth`), preventing concurrent refresh
 * token rotation races that trigger backend reuse detection.
 */
export const refreshAccessTokenSingleFlight = () => {
  if (refreshTokenPromise) {
    return refreshTokenPromise;
  }

  refreshTokenPromise = (async () => {
    const res = await axios.post(
      `${env.API_BASE_URL}/auth/refresh-token`,
      {},
      {
        withCredentials: true,
        timeout: REQUEST_TIMEOUT_MS,
        headers: { "X-Requested-With": "XMLHttpRequest" },
      }
    );
    const data = res.data?.data || res.data;
    const newAccessToken = data?.accessToken || data?.token;

    if (!newAccessToken) {
      throw new Error("Missing access token in refresh response");
    }

    store.dispatch(
      setCredentials({
        accessToken: newAccessToken,
        user: data?.user,
      })
    );
    clearAxiosAuthHeader();

    return {
      accessToken: newAccessToken,
      user: data?.user || null,
    };
  })().finally(() => {
    refreshTokenPromise = null;
  });

  return refreshTokenPromise;
};

axiosInstance.interceptors.request.use(
  (config) => {
    const token = store.getState()?.auth?.token;
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Ensure FormData payloads do not inherit an explicit application/json Content-Type,
    // allowing Axios and the browser to set 'multipart/form-data; boundary=...'
    if (config.data instanceof FormData) {
      if (config.headers?.delete) {
        config.headers.delete("Content-Type");
      } else if (config.headers) {
        delete config.headers["Content-Type"];
        delete config.headers["content-type"];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

const normalizeError = (error) => {
  const message =
    error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    "An unexpected error occurred. Please try again.";

  const customError = new Error(message);
  customError.status = error.response?.status;
  customError.data = error.response?.data;
  customError.code = error.response?.data?.code;
  return customError;
};

axiosInstance.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const requestUrl = originalRequest.url || "";

    const isNoRefreshAuthEndpoint = matchesAnyEndpoint(
      requestUrl,
      AUTH_NO_REFRESH_ENDPOINTS
    );
    const isAuthMeEndpoint = requestUrl.includes("/auth/me");

    // Attempt a single-flight silent refresh on 401 for protected API calls
    if (status === 401 && !isNoRefreshAuthEndpoint && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const { accessToken } = await refreshAccessTokenSingleFlight();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return axiosInstance(originalRequest);
      } catch (refreshErr) {
        // Let /auth/me callers (checkAuth / ProtectedRoute) handle 401 without forcing a hard reload loop
        if (!isAuthMeEndpoint) {
          handleSessionTermination({ broadcast: true });
        }
        return Promise.reject(normalizeError(refreshErr));
      }
    } else if (status === 401 && !isNoRefreshAuthEndpoint && !isAuthMeEndpoint) {
      handleSessionTermination({ broadcast: true });
    }

    return Promise.reject(normalizeError(error));
  }
);

export default axiosInstance;
