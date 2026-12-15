import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  ApiClientError,
  fetchAuthArchitectureStatus,
  loginWithBackend
} from '../services/apiClient';
import { AuthArchitectureStatusData } from '../types/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { startDemoSession, setAuthenticatedSession } = useVault();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthArchitectureStatusData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAuthArchitectureStatus(controller.signal)
      .then((data) => setAuthStatus(data))
      .catch(() => setAuthStatus(null));

    return () => controller.abort();
  }, []);

  const validate = (): boolean => {
    const errors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!validate()) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginWithBackend({
        email: email.trim().toLowerCase(),
        password
      });
      setAuthenticatedSession(result.user, result.accessToken);
      setSuccessMessage('Signed in successfully. Redirecting...');
      navigate(result.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.statusCode === 0) {
          setErrorMessage(
            'Unable to reach the backend API server. Verify the backend is running on the configured VITE_API_BASE_URL.'
          );
        } else if (err.statusCode === 503) {
          setErrorMessage(
            `${err.code}: ${err.message}. Connect MongoDB or use the UI Preview mode below if exploring without a database.`
          );
        } else {
          setErrorMessage(`${err.code}: ${err.message}`);
        }
      } else {
        setErrorMessage('Unexpected error while attempting sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSession = () => {
    startDemoSession({
      email: email.trim() || undefined,
      role: 'holder'
    });
    navigate('/dashboard');
  };

  const jwtActive = authStatus?.status === 'active_jwt_hs256';

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-top-bar">
          <Link to="/" className="auth-back-link">
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </Link>
          <StatusBadge
            tone={jwtActive ? 'ok' : 'warning'}
            label={jwtActive ? 'Backend JWT Auth Active' : 'Checking Auth API...'}
          />
        </div>

        <div className="card auth-card">
          <div className="auth-card-header">
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="auth-title">Sign in to ZKPP Vault</h1>
              <p className="auth-subtitle">
                Authenticate via Bearer JWT to access your documents, ZKP proofs, and role workspace.
              </p>
            </div>
          </div>

          {errorMessage && (
            <AlertBanner variant="error" title="Sign In Failed">
              {errorMessage}
            </AlertBanner>
          )}

          {successMessage && (
            <AlertBanner variant="success" title="Success">
              {successMessage}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="form-field">
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className={`form-input ${fieldErrors.email ? 'form-input-error' : ''}`}
                placeholder="name@organization.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
              />
              {fieldErrors.email && <p className="form-error-text">{fieldErrors.email}</p>}
            </div>

            <div className="form-field">
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <div className="password-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`form-input password-input ${
                    fieldErrors.password ? 'form-input-error' : ''
                  }`}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {fieldErrors.password && <p className="form-error-text">{fieldErrors.password}</p>}
            </div>

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              <LogIn size={16} />
              <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>

          <div className="auth-divider">
            <span>Offline UI Preview</span>
          </div>

          <div className="auth-demo-box">
            <p className="auth-demo-note">
              Need to inspect the client UI without a running MongoDB instance? Enter a temporary
              local demo session (never accesses protected backend RBAC APIs).
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={handleDemoSession}
            >
              Continue in Offline Demo Preview
            </button>
          </div>

          <p className="auth-footer-link">
            Don&apos;t have an account? <Link to="/register">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
};
