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
      onErrorToast,
      fallbackErrorMsg,
    }) => {
      try {
        dispatch(loginStart());
        const data = await serviceCall();
        dispatch(onSuccessAction(data));
        if (data?.accessToken || data?.token) {
          broadcastAuthEvent("LOGIN", {
            userId: data?.user?.id || data?.user?._id || null,
          });
        }
        onSuccessToast();
        return data;
      } catch (err) {
        const errMsg = err.message || fallbackErrorMsg;
        dispatch(loginFailure(errMsg));
        onErrorToast(err);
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
        onErrorToast: showToast.auth.loginError,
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
        onErrorToast: showToast.auth.registerError,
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
        onErrorToast: showToast.auth.loginError,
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
      try {
        if (!activeToken) {
          const refreshed = await refreshAccessTokenSingleFlight();
          return refreshed?.user || null;
        }

        const response = await authService.getCurrentUser();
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
