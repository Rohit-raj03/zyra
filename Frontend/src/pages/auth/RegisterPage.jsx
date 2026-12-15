import React from "react";
import { RegisterForm } from "../../features/auth/components/RegisterForm.jsx";
import { AuthShell } from "../../shared/components/ui/AuthShell.jsx";
import { BRAND } from "../../shared/constants/branding.js";

export const RegisterPage = () => {
  return (
    <AuthShell
      title="Create an account"
      subtitle={`Start collaborating with your team on ${BRAND.COMPANY_NAME}`}
    >
      <RegisterForm />
    </AuthShell>
  );
};

export default RegisterPage;
