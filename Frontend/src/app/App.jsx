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
import { Toaster } from "../shared/components/ui/Toaster.jsx";

export const App = () => {
  const dispatch = useDispatch();
  const { checkAuth } = useAuth();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    return subscribeToAuthEvents((event) => {
      if (event?.type === "LOGOUT") {
        clearAxiosAuthHeader();
        clearClientAuthStorage();
        dispatch(logoutAction());
        emitSessionReset();
      } else if (event?.type === "LOGIN") {
        // Another tab logged in. This tab shares the HttpOnly refresh cookie,
        // so re-hydrate the in-memory session straight from the server.
        checkAuth();
      }
    });
  }, [dispatch, checkAuth]);

  return (
    <>
      <Toaster />
      <AppRouter />
    </>
  );
};

export default App;
