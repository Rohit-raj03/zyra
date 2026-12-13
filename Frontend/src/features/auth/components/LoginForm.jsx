import React, { useState, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Mail, Lock, User } from "lucide-react";
import { FormField } from "../../../shared/components/ui/FormField.jsx";
import { PasswordInput } from "../../../shared/components/ui/PasswordInput.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import {
  validateLogin,
  parseAuthFormError,
} from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";
import { env } from "../../../config/env.js";
import { GoogleLoginButton } from "./GoogleLoginButton.jsx";
import { AuthFormAlert } from "./AuthFormAlert.jsx";
import { AuthDivider } from "./AuthCardLayout.jsx";

export const LoginForm = () => {
  const location = useLocation();
  const [values, setValues] = useState({
    email: location.state?.email || "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const { login, loginWithGoogle, loading } = useAuth();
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

    const validationErrors = validateLogin(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    try {
      await login({
        email: values.email.trim(),
        password: values.password,
      });
      navigate(ROUTES.DASHBOARD, { replace: true });
    } catch (err) {
      setErrors(parseAuthFormError(err, "Invalid email or password"));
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
          parseAuthFormError(err, "Google sign in failed. Please try again."),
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

  const EmailOrUserIcon =
    values.email.length > 0 && !values.email.includes("@") ? User : Mail;

  return (
    <div className="space-y-4">
      <AuthFormAlert message={errors.form} isPending={errors.isPending} />

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <FormField
          label="Email Address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="alex@cloudagentra.com"
          value={values.email}
          onChange={handleChange}
          icon={EmailOrUserIcon}
          error={errors.email}
          disabled={loading}
        />
        <PasswordInput
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          icon={Lock}
          showPasswordToggle={true}
          error={errors.password}
          disabled={loading}
        />
        <div className="flex justify-end -mt-1.5 pb-0.5">
          <Link
            to={ROUTES.FORGOT_PASSWORD}
            className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Forgot password?
          </Link>
        </div>
        <Button
          type="submit"
          loading={loading}
          disabled={loading}
          className="w-full"
        >
          {loading ? "Signing in..." : "Sign In"}
        </Button>
      </form>

      {env.GOOGLE_CLIENT_ID && (
        <>
          <AuthDivider label="Or" />

          <GoogleLoginButton
            text="continue_with"
            onSuccess={handleGoogleSuccess}
            onError={handleGoogleError}
            disabled={loading}
          />
        </>
      )}

      <div className="text-center text-[13px] text-slate-500 pt-1">
        Don't have an account?{" "}
        <Link
          to={ROUTES.REGISTER}
          className="text-primary hover:text-primary-hover font-semibold hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          Create Account
        </Link>
      </div>
    </div>
  );
};

export default LoginForm;
