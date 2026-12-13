import React, { useEffect } from "react";
import { useDispatch } from "react-redux";
import { AppRouter } from "./router/AppRouter.jsx";
import { useAuth } from "../features/auth/hooks/useAuth.js";
import { logout as logoutAction } from "../features/auth/store/authSlice.js";
import { clearAxiosAuthHeader } from "../shared/api/axios.js";
import {
  clearClientAuthStorage,
  emitSessionReset,
  subscribeToAuthEvents,
} from "../shared/api/sessionEvents.js";
import { ToastProvider } from "../shared/context/ToastContext.jsx";

export const App = () => {
  const dispatch = useDispatch();
  const { checkAuth } = useAuth();

  useEffect(() => {
    // checkAuth resolves (never rejects) on failure, but guard the call site so
    // an unexpected error can never surface as an unhandled promise rejection.
    checkAuth().catch((err) => {
      console.error("Initial auth check failed:", err?.message);
    });
  }, [checkAuth]);

  useEffect(() => {
    return subscribeToAuthEvents((event) => {
      const rehydrate = () => {
        checkAuth().catch((err) => {
          console.error("Cross-tab auth re-hydration failed:", err?.message);
        });
      };

      if (event?.type === "LOGOUT") {
        clearAxiosAuthHeader();
        clearClientAuthStorage();
        dispatch(logoutAction());
        emitSessionReset();
      } else if (event?.type === "LOGIN") {
        // Another tab logged in. This tab shares the HttpOnly refresh cookie,
        // so re-hydrate the in-memory session straight from the server.
        rehydrate();
      } else if (event?.type === "CREDENTIALS_UPDATED") {
        // A password change in another tab rotated the session; re-hydrate so
        // this tab adopts the fresh access token instead of using a revoked one.
        rehydrate();
      }
    });
  }, [dispatch, checkAuth]);

  return (
    <ToastProvider>
      <AppRouter />
    </ToastProvider>
  );
};

export default App;
