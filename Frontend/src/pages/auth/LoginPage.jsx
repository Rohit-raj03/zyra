import React from "react";
import { LoginForm } from "../../features/auth/components/LoginForm.jsx";
import { AuthShell } from "../../shared/components/ui/AuthShell.jsx";
import { BRAND } from "../../shared/constants/branding.js";

export const LoginPage = () => {
  return (
    <AuthShell
      title="Welcome back"
      subtitle={`Sign in with your ${BRAND.COMPANY_NAME} account`}
    >
      <LoginForm />
    </AuthShell>
  );
};

export default LoginPage;
