import { useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  loginStart,
  loginSuccess,
  loginFailure,
  registerSuccess,
  updateUserProfile,
  clearError,
  setAuthChecked,
  logout as logoutAction,
} from "../store/authSlice.js";
import { authService } from "../services/auth.service.js";
import {
  clearAxiosAuthHeader,
  refreshAccessTokenSingleFlight,
} from "../../../shared/api/axios.js";
import {
  broadcastAuthEvent,
  clearClientAuthStorage,
  emitSessionReset,
} from "../../../shared/api/sessionEvents.js";
import { showToast } from "../../../shared/utils/toast.js";

let activeCheckAuthPromise = null;

export function useAuth() {
  const dispatch = useDispatch();
  const { user, token, isAuthenticated, authChecked, loading, error } =
    useSelector((state) => state.auth);

  // Keep latest token in a ref so `checkAuth` remains referentially stable
  // across token changes (login, silent refresh, logout).
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const runAuthFlow = useCallback(
    async ({
      serviceCall,
      onSuccessAction,
      onSuccessToast,
      fallbackErrorMsg,
    }) => {
      try {
        dispatch(loginStart());
        const data = await serviceCall();
        dispatch(onSuccessAction(data));

        // Only celebrate a real authenticated session. Registrations that end
        // in "pending approval" return no token and must not show a success
        // toast implying the user is already signed in.
        const hasToken = Boolean(data?.accessToken || data?.token);
        if (hasToken) {
          broadcastAuthEvent("LOGIN", {
            userId: data?.user?.id || data?.user?._id || null,
          });
          onSuccessToast?.();
        }
        return data;
      } catch (err) {
        const errMsg = err?.message || fallbackErrorMsg;
        dispatch(loginFailure(errMsg));
        // Errors are rendered inline by each form; re-throw so callers can
        // surface them without duplicating a toast notification.
        throw err;
      }
    },
    [dispatch]
  );

  const login = useCallback(
    (credentials) =>
      runAuthFlow({
        serviceCall: () => authService.login(credentials),
        onSuccessAction: loginSuccess,
        onSuccessToast: showToast.auth.loginSuccess,
        fallbackErrorMsg: "Login failed",
      }),
    [runAuthFlow]
  );

  const register = useCallback(
    (userData) =>
      runAuthFlow({
        serviceCall: () => authService.register(userData),
        onSuccessAction: registerSuccess,
        onSuccessToast: showToast.auth.registerSuccess,
        fallbackErrorMsg: "Registration failed",
      }),
    [runAuthFlow]
  );

  const loginWithGoogle = useCallback(
    (credential) =>
      runAuthFlow({
        serviceCall: () => authService.googleLogin(credential),
        onSuccessAction: loginSuccess,
        onSuccessToast: showToast.auth.loginSuccess,
        fallbackErrorMsg: "Google sign in failed",
      }),
    [runAuthFlow]
  );

  const checkAuth = useCallback(async (overrideToken) => {
    if (activeCheckAuthPromise) {
      return activeCheckAuthPromise;
    }

    activeCheckAuthPromise = (async () => {
      const activeToken = overrideToken || tokenRef.current;
      // Guard against an indefinite loading state if the network stalls
      // without ever returning a response.
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      try {
        if (!activeToken) {
          const refreshed = await refreshAccessTokenSingleFlight();
          return refreshed?.user || null;
        }

        const response = await authService.getCurrentUser({
          signal: controller.signal,
        });
        const freshUser = response?.user || response?.data?.user;
        if (freshUser) {
          dispatch(updateUserProfile(freshUser));
          return freshUser;
        }
        return null;
      } catch (err) {
        const status = err?.status ?? err?.response?.status;
        if (status === 401 || status === 403 || !activeToken) {
          clearAxiosAuthHeader();
          dispatch(logoutAction());
          emitSessionReset();
        }
        return null;
      } finally {
        clearTimeout(timeoutId);
        dispatch(setAuthChecked());
        activeCheckAuthPromise = null;
      }
    })();

    return activeCheckAuthPromise;
  }, [dispatch]);

  const updateProfile = useCallback(
    (updatedFields) => {
      dispatch(updateUserProfile(updatedFields));
    },
    [dispatch]
  );

  const clearAuthError = useCallback(() => {
    dispatch(clearError());
  }, [dispatch]);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Best-effort logout; continue client teardown
    } finally {
      clearAxiosAuthHeader();
      clearClientAuthStorage();
      dispatch(logoutAction());
      emitSessionReset();
      broadcastAuthEvent("LOGOUT");
      showToast.auth.logoutSuccess();
    }
  }, [dispatch]);

  return {
    user,
    token,
    isAuthenticated,
    authChecked,
    loading,
    error,
    login,
    register,
    loginWithGoogle,
    checkAuth,
    updateProfile,
    clearAuthError,
    logout,
  };
}

export default useAuth;
