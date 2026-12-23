import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { startDemo } from "./demo/mode";

const emptyEmployeeForm = { name: "", email: "", phone: "", department: "", password: "" };

function hasRecoveryTokens() {
  if (typeof window === "undefined") return false;
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  return hash.includes("type=recovery") || search.includes("type=recovery");
}

const EMAIL_CONFIRMATION_MESSAGE =
  "Account created! Please check your email and click the confirmation link to activate your account. Only confirmed accounts can log in.";

export default function Auth({ supabase, authError, onRegistered }) {
  const [mode, setMode] = useState("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [verifiedCompany, setVerifiedCompany] = useState(null);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("");
  const [resetPasswordForm, setResetPasswordForm] = useState({ password: "", confirmPassword: "" });
  const [adminForm, setAdminForm] = useState({
    companyName: "",
    gstNumber: "",
    phone: "",
    email: "",
    password: "",
  });
  const [companyCodeInput, setCompanyCodeInput] = useState("");
  const [employeeForm, setEmployeeForm] = useState(emptyEmployeeForm);

  const title = useMemo(() => {
    if (mode === "admin") return "Register as Admin";
    if (mode === "employee-code" || mode === "employee-details") return "Register as Employee";
    if (mode === "forgot-password") return "Reset Password";
    if (mode === "reset-password") return "Create New Password";
    return "Login";
  }, [mode]);

  useEffect(() => {
    if (hasRecoveryTokens()) {
      resetMessages();
      setMode("reset-password");
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        resetMessages();
        setMode("reset-password");
      }
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  const resetMessages = () => {
    setMessage("");
    setError("");
  };

  // The database reads these details once the email is confirmed. See complete_registration() in schema.sql.
  const register = async (form, registration) => {
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: form.email.trim().toLowerCase(),
      password: form.password,
      options: { emailRedirectTo: `${window.location.origin}/login`, data: { registration } },
    });
    if (signUpError) throw signUpError;
    if (data.user?.identities?.length === 0) {
      throw new Error("This email is already registered. Please use the Login button.");
    }
    onRegistered();
    setMode("login");
    // With email confirmation off, Supabase signs the person in and App opens their workspace.
    setMessage(data.session ? "Account created. Opening your workspace..." : EMAIL_CONFIRMATION_MESSAGE);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: loginForm.email.trim().toLowerCase(),
        password: loginForm.password,
      });

      if (signInError) throw signInError;
      setMessage("Login successful. Loading your dashboard...");
    } catch (signInError) {
      if (signInError.message?.toLowerCase().includes("email not confirmed")) {
        setError("Verify your email from the confirmation link before signing in.");
      } else {
        setError(signInError.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    resetMessages();
    setLoading(true);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(forgotPasswordEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }

    setMessage("Password reset link sent! Check your email inbox.");
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    resetMessages();

    if (resetPasswordForm.password.length < 6) {
      setError("Use a password with at least 6 characters.");
      return;
    }

    if (resetPasswordForm.password !== resetPasswordForm.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({
      password: resetPasswordForm.password,
    });
    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setResetPasswordForm({ password: "", confirmPassword: "" });
    window.history.replaceState({}, document.title, "/login");
    setMode("login");
    setMessage("Your password has been updated. Sign in with your new password.");
  };

  const handleResendVerification = async () => {
    resetMessages();

    if (!loginForm.email) {
      setError("Enter your email first so we know where to resend the verification link.");
      return;
    }

    setLoading(true);
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: loginForm.email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth`,
      },
    });
    setLoading(false);

    if (resendError) {
      setError(resendError.message);
      return;
    }

    setMessage("Verification email sent again. Check your inbox and spam folder.");
  };

  const handleAdminRegister = async (event) => {
    event.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await register(adminForm, {
        kind: "company",
        company_name: adminForm.companyName,
        gst_number: adminForm.gstNumber,
        phone: adminForm.phone,
      });
    } catch (registrationError) {
      setError(registrationError.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCompanyCode = async (event) => {
    event.preventDefault();
    resetMessages();
    setLoading(true);
    const { data: matches, error: verifyError } = await supabase.rpc("find_company_by_code", { code: companyCodeInput });
    setLoading(false);
    const data = matches?.[0];
    if (verifyError || !data) {
      setError("We couldn't find an active company with that code.");
      return;
    }
    setVerifiedCompany(data);
    setMode("employee-details");
  };

  const handleEmployeeRegister = async (event) => {
    event.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await register(employeeForm, {
        kind: "employee",
        company_code: companyCodeInput,
        name: employeeForm.name,
        phone: employeeForm.phone,
        department: employeeForm.department,
      });
      setEmployeeForm(emptyEmployeeForm);
      setVerifiedCompany(null);
      setCompanyCodeInput("");
    } catch (registrationError) {
      setError(registrationError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-route-shell">
      <header className="marketing-header auth-header">
        <Link to="/" className="public-brand">
          <span className="public-brand-mark">WP</span>
          <span className="public-brand-text">WorkPulse</span>
        </Link>
      </header>

      <div className="auth-center">
        <aside className="auth-showcase">
          <Link to="/" className="public-brand">
            <span className="public-brand-mark">WP</span>
            <span className="public-brand-text">WorkPulse</span>
          </Link>
          <div className="stack">
            <h2>Operations software your team will enjoy using.</h2>
            <p>WorkPulse gives growing companies one clean place to run attendance, approvals, and workforce workflows.</p>
          </div>
          <ul className="auth-bullet-list">
            <li>Attendance and HR workflows in one system</li>
            <li>Role-based access for admins, HR, and employees</li>
            <li>Clean reporting, payroll, and approval tracking</li>
          </ul>
        </aside>

        <div className="auth-form-panel">
          <div className="auth-minimal-card">
            <div className="auth-card-brand">
              <span className="public-brand-mark">WP</span>
              <strong>WorkPulse</strong>
            </div>

            <div className="section-header auth-card-header">
              <h1>{mode === "login" ? "Welcome back" : title}</h1>
              <p>Secure access for your team workspace.</p>
            </div>

            {!!authError && <div className="alert error">{authError}</div>}
            {!!error && <div className="alert error">{error}</div>}
            {!!message && <div className="alert success">{message}</div>}
            {mode === "login" && (
              <form onSubmit={handleLogin} className="stack">
                <label>
                  Email
                  <input
                    type="email"
                    value={loginForm.email}
                    onChange={(event) => setLoginForm((current) => ({ ...current, email: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={loginForm.password}
                    onChange={(event) => setLoginForm((current) => ({ ...current, password: event.target.value }))}
                    required
                  />
                </label>
                <button className="primary-button full-width" type="submit" disabled={loading}>
                  {loading ? "Signing In..." : "Login"}
                </button>
                <button type="button" className="ghost-button full-width" onClick={() => startDemo("admin")}>
                  Try demo, no signup
                </button>
                <div className="auth-link-list">
                  <button type="button" className="text-button" onClick={() => setMode("admin")}>
                    Register a Company
                  </button>
                  <button type="button" className="text-button" onClick={() => setMode("employee-code")}>
                    Register as Employee
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      resetMessages();
                      setForgotPasswordEmail(loginForm.email);
                      setMode("forgot-password");
                    }}
                  >
                    Forgot Password
                  </button>
                  <button type="button" className="text-button" onClick={handleResendVerification} disabled={loading}>
                    Resend Verification
                  </button>
                </div>
              </form>
            )}

            {mode === "forgot-password" && (
              <form onSubmit={handleForgotPassword} className="stack">
                <label>
                  Email
                  <input
                    type="email"
                    value={forgotPasswordEmail}
                    onChange={(event) => setForgotPasswordEmail(event.target.value)}
                    required
                  />
                </label>
                <button className="primary-button full-width" type="submit" disabled={loading}>
                  {loading ? "Sending..." : "Send Reset Link"}
                </button>
                <button type="button" className="text-button" onClick={() => setMode("login")}>
                  Back to Login
                </button>
              </form>
            )}

            {mode === "reset-password" && (
              <form onSubmit={handleResetPassword} className="stack">
                <label>
                  New Password
                  <input
                    type="password"
                    value={resetPasswordForm.password}
                    onChange={(event) =>
                      setResetPasswordForm((current) => ({ ...current, password: event.target.value }))
                    }
                    required
                  />
                </label>
                <label>
                  Confirm Password
                  <input
                    type="password"
                    value={resetPasswordForm.confirmPassword}
                    onChange={(event) =>
                      setResetPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))
                    }
                    required
                  />
                </label>
                <button className="primary-button full-width" type="submit" disabled={loading}>
                  {loading ? "Updating..." : "Update Password"}
                </button>
              </form>
            )}

          {mode === "admin" && (
            <form onSubmit={handleAdminRegister} className="stack">
              <div className="grid-two">
                <label>
                  Company Name
                  <input
                    value={adminForm.companyName}
                    onChange={(event) =>
                      setAdminForm((current) => ({ ...current, companyName: event.target.value }))
                    }
                    required
                  />
                </label>
                <label>
                  GST Number
                  <input
                    value={adminForm.gstNumber}
                    onChange={(event) => setAdminForm((current) => ({ ...current, gstNumber: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Phone
                  <input
                    value={adminForm.phone}
                    onChange={(event) => setAdminForm((current) => ({ ...current, phone: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={adminForm.email}
                    onChange={(event) => setAdminForm((current) => ({ ...current, email: event.target.value }))}
                    required
                  />
                </label>
              </div>
              <label>
                Password
                <input
                  type="password"
                  minLength={8}
                  value={adminForm.password}
                  onChange={(event) => setAdminForm((current) => ({ ...current, password: event.target.value }))}
                  required
                />
              </label>
              <p>You can upload your company documents after you log in.</p>
              <button className="primary-button full-width" type="submit" disabled={loading}>
                {loading ? "Creating..." : "Create Admin Account"}
              </button>
              <button type="button" className="text-button" onClick={() => setMode("login")}>
                Back to Login
              </button>
            </form>
          )}

          {mode === "employee-code" && (
            <form onSubmit={handleVerifyCompanyCode} className="stack">
              <label>
                Company Code
                <input
                  inputMode="numeric"
                  minLength={10}
                  maxLength={10}
                  value={companyCodeInput}
                  onChange={(event) => setCompanyCodeInput(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                />
              </label>
              <button className="primary-button full-width" type="submit" disabled={loading}>
                {loading ? "Verifying..." : "Verify Company Code"}
              </button>
              <button type="button" className="text-button" onClick={() => setMode("login")}>
                Back to Login
              </button>
            </form>
          )}

          {mode === "employee-details" && verifiedCompany && (
            <form onSubmit={handleEmployeeRegister} className="stack">
              <div className="inline-banner">
                <strong>{verifiedCompany.name}</strong>
                <span>Your account will be linked to this company.</span>
              </div>
              <div className="grid-two">
                <label>
                  Full Name
                  <input
                    value={employeeForm.name}
                    onChange={(event) => setEmployeeForm((current) => ({ ...current, name: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Work Email
                  <input
                    type="email"
                    value={employeeForm.email}
                    onChange={(event) => setEmployeeForm((current) => ({ ...current, email: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Phone
                  <input
                    value={employeeForm.phone}
                    onChange={(event) => setEmployeeForm((current) => ({ ...current, phone: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Department
                  <input
                    value={employeeForm.department}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({ ...current, department: event.target.value }))
                    }
                    required
                  />
                </label>
              </div>
              <label>
                Password
                <input
                  type="password"
                  minLength={8}
                  value={employeeForm.password}
                  onChange={(event) => setEmployeeForm((current) => ({ ...current, password: event.target.value }))}
                  required
                />
              </label>
              <p>You will take your face photo from your profile after you log in.</p>
              <div className="row-end">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => {
                    setMode("employee-code");
                    setVerifiedCompany(null);
                  }}
                >
                  Back
                </button>
                <button className="primary-button" type="submit" disabled={loading}>
                  {loading ? "Registering..." : "Create Employee Account"}
                </button>
              </div>
            </form>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
