import React, { useState, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock } from "lucide-react";
import { FormField } from "../../../shared/components/ui/FormField.jsx";
import { PasswordInput } from "../../../shared/components/ui/PasswordInput.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import {
  validateRegister,
  parseAuthFormError,
} from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";
import { env } from "../../../config/env.js";
import { GoogleLoginButton } from "./GoogleLoginButton.jsx";
import { AuthFormAlert } from "./AuthFormAlert.jsx";
import { AuthDivider } from "./AuthCardLayout.jsx";
import { PasswordRequirements } from "./PasswordRequirements.jsx";

export const RegisterForm = () => {
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const { register, loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name] || errors.form) {
      setErrors((prev) => ({ ...prev, [name]: undefined, form: undefined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const validationErrors = validateRegister(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    try {
      const res = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      if (res?.accessToken || res?.token) {
        navigate(ROUTES.DASHBOARD, { replace: true });
      } else {
        setErrors({
          form:
            res?.message ||
            "Your registration request is pending administrator approval.",
          isPending: true,
        });
      }
    } catch (err) {
      setErrors(parseAuthFormError(err, "Registration failed"));
    }
  };

  const handleGoogleSuccess = useCallback(
    async (credential) => {
      if (loading) return;
      try {
        setErrors({});
        await loginWithGoogle(credential);
        navigate(ROUTES.DASHBOARD, { replace: true });
      } catch (err) {
        setErrors(
          parseAuthFormError(
            err,
            "Google registration failed. Please try again.",
          ),
        );
      }
    },
    [loading, loginWithGoogle, navigate],
  );

  const handleGoogleError = useCallback((err) => {
    setErrors({
      form: err?.message || "Unable to initialize Google Sign In.",
      isPending: false,
    });
  }, []);

  return (
    <div className="space-y-4">
      <AuthFormAlert message={errors.form} isPending={errors.isPending} />

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <FormField
          label="Full Name"
          name="name"
          autoComplete="name"
          placeholder="Alex Johnson"
          value={values.name}
          onChange={handleChange}
          icon={User}
          error={errors.name}
          disabled={loading}
        />
        <FormField
          label="Email Address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="alex@cloudagentra.com"
          value={values.email}
          onChange={handleChange}
          icon={Mail}
          error={errors.email}
          disabled={loading}
        />
        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={values.password}
          onChange={handleChange}
          icon={Lock}
          showPasswordToggle={true}
          error={errors.password}
          disabled={loading}
        />
        <PasswordRequirements password={values.password} />
        <div className="pt-1">
          <Button
            type="submit"
            loading={loading}
            disabled={loading}
            className="w-full"
          >
            {loading ? "Creating account..." : "Create Account"}
          </Button>
        </div>
      </form>

      {env.GOOGLE_CLIENT_ID && (
        <>
          <AuthDivider label="Or sign up with" />

          <GoogleLoginButton
            text="signup_with"
            onSuccess={handleGoogleSuccess}
            onError={handleGoogleError}
            disabled={loading}
          />
        </>
      )}

      <div className="text-center text-[13px] text-slate-500 pt-1">
        Already have an account?{" "}
        <Link
          to={ROUTES.LOGIN}
          className="text-primary hover:text-primary-hover font-semibold hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
};

export default RegisterForm;
