import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, ShieldCheck, UserPlus } from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  ApiClientError,
  fetchAuthArchitectureStatus,
  registerWithBackend
} from '../services/apiClient';
import { AuthArchitectureStatusData, UserRole } from '../types/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegisterErrors {
  displayName?: string;
  email?: string;
  organizationId?: string;
  password?: string;
  confirmPassword?: string;
}

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { startDemoSession, setAuthenticatedSession } = useVault();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('holder');
  const [organizationId, setOrganizationId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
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
    const errors: RegisterErrors = {};
    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      errors.displayName = 'Full name must be between 2 and 120 characters.';
    }

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (role === 'verifier' && organizationId.trim().length < 2) {
      errors.organizationId = 'Organization identifier is required for verifier accounts.';
    }

    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Password must include at least one letter and one number.';
    }

    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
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
      const result = await registerWithBackend({
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        organizationId: organizationId.trim() || undefined
      });
      setAuthenticatedSession(result.user, result.accessToken);
      setSuccessMessage('Account registered successfully. Redirecting...');
      navigate(result.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.statusCode === 0) {
          setErrorMessage(
            'Unable to reach the backend API server. Verify the backend is running.'
          );
        } else if (err.statusCode === 503) {
          setErrorMessage(
            `${err.code}: ${err.message}. MongoDB must be connected to persist new user accounts.`
          );
        } else {
          setErrorMessage(`${err.code}: ${err.message}`);
        }
      } else {
        setErrorMessage('Unexpected error while attempting registration.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSession = () => {
    startDemoSession({
      displayName: displayName.trim() || undefined,
      email: email.trim() || undefined,
      role,
      organizationId: organizationId.trim() || undefined
    });
    navigate('/dashboard');
  };

  const jwtActive = authStatus?.status === 'active_jwt_hs256';

  return (
    <div className="auth-page">
      <div className="auth-container auth-container-wide">
        <div className="auth-top-bar">
          <Link to="/" className="auth-back-link">
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </Link>
          <StatusBadge
            tone={jwtActive ? 'ok' : 'warning'}
            label={jwtActive ? 'Backend Registration Active' : 'Checking Auth API...'}
          />
        </div>

        <div className="card auth-card">
          <div className="auth-card-header">
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="auth-title">Create a ZKPP Vault Account</h1>
              <p className="auth-subtitle">
                Register as a Credential Holder, Verifier Organization, or Administrator.
              </p>
            </div>
          </div>

          {errorMessage && (
            <AlertBanner variant="error" title="Registration Error">
              {errorMessage}
            </AlertBanner>
          )}

          {successMessage && (
            <AlertBanner variant="success" title="Registration Complete">
              {successMessage}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="grid-2">
              <div className="form-field">
                <label htmlFor="reg-name" className="form-label">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  className={`form-input ${fieldErrors.displayName ? 'form-input-error' : ''}`}
                  placeholder="Kavya Sharma"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (fieldErrors.displayName) {
                      setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
                    }
                  }}
                />
                {fieldErrors.displayName && (
                  <p className="form-error-text">{fieldErrors.displayName}</p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="reg-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="reg-email"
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
            </div>

            <div className="grid-2">
              <div className="form-field">
                <label htmlFor="reg-role" className="form-label">
                  Account Role
                </label>
                <select
                  id="reg-role"
                  className="form-input"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                >
                  <option value="holder">Credential Holder (Submit &amp; Prove)</option>
                  <option value="verifier">Verifier Organization (Request &amp; Verify)</option>
                  <option value="admin">Administrator (RBAC, Logs &amp; Governance)</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="reg-org" className="form-label">
                  Organization ID {role === 'verifier' ? '(Required)' : '(Optional)'}
                </label>
                <input
                  id="reg-org"
                  type="text"
                  className={`form-input ${fieldErrors.organizationId ? 'form-input-error' : ''}`}
                  placeholder="org-compliance-01"
                  value={organizationId}
                  onChange={(e) => {
                    setOrganizationId(e.target.value);
                    if (fieldErrors.organizationId) {
                      setFieldErrors((prev) => ({ ...prev, organizationId: undefined }));
                    }
                  }}
                />
                {fieldErrors.organizationId && (
                  <p className="form-error-text">{fieldErrors.organizationId}</p>
                )}
              </div>
            </div>

            <div className="grid-2">
              <div className="form-field">
                <label htmlFor="reg-password" className="form-label">
                  Password
                </label>
                <div className="password-input-wrap">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`form-input password-input ${
                      fieldErrors.password ? 'form-input-error' : ''
                    }`}
                    placeholder="Min 8 chars, letters & numbers"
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

              <div className="form-field">
                <label htmlFor="reg-confirm-password" className="form-label">
                  Confirm Password
                </label>
                <div className="password-input-wrap">
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`form-input password-input ${
                      fieldErrors.confirmPassword ? 'form-input-error' : ''
                    }`}
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="form-error-text">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              <UserPlus size={16} />
              <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
            </button>
          </form>

          <div className="auth-divider">
            <span>Offline UI Preview</span>
          </div>

          <div className="auth-demo-box">
            <p className="auth-demo-note">
              If MongoDB is unavailable locally, you can inspect the non-protected UI flows in a
              temporary client-side Demo Session.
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
            Already have an account? <Link to="/login">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  );
};
