import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Shield,
  UserCircle2
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  fetchAuthArchitectureStatus,
  fetchCurrentAuthenticatedUser
} from '../services/apiClient';
import { AuthArchitectureStatusData } from '../types/api';
import { formatDisplayDate } from '../utils/documentValidation';

export const ProfilePage: React.FC = () => {
  const { user, accessToken, startDemoSession, logout, dashboardMetrics } = useVault();
  const navigate = useNavigate();
  const [authStatus, setAuthStatus] = useState<AuthArchitectureStatusData | null>(null);
  const [verifiedJwtUser, setVerifiedJwtUser] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAuthArchitectureStatus(controller.signal)
      .then((data) => setAuthStatus(data))
      .catch(() => setAuthStatus(null));

    if (accessToken) {
      fetchCurrentAuthenticatedUser(accessToken, controller.signal)
        .then((res) => setVerifiedJwtUser(Boolean(res.user)))
        .catch(() => setVerifiedJwtUser(false));
    } else {
      setVerifiedJwtUser(null);
    }

    return () => controller.abort();
  }, [accessToken]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Profile &amp; Account</h1>
          <p className="page-description">
            Account details, active JWT session verification, and role-based access summary.
          </p>
        </div>

        {user ? (
          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        ) : (
          <Link to="/login" className="btn btn-primary">
            <LogIn size={15} />
            <span>Sign In</span>
          </Link>
        )}
      </div>

      {!user ? (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <UserCircle2 size={18} color="#155eef" />
              <span>No Active Session</span>
            </h2>
            <StatusBadge tone="neutral" label="Guest Mode" />
          </div>
          <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
            You are currently browsing in guest preview mode. Sign in with your registered account
            to obtain a signed Bearer JWT or start an offline demo session.
          </p>
          <div className="page-actions">
            <Link to="/login" className="btn btn-primary">
              <LogIn size={15} />
              <span>Go to Login</span>
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => startDemoSession()}
            >
              Start Offline Demo Preview
            </button>
          </div>
        </div>
      ) : (
        <>
          {user.authMode === 'demo_session' && (
            <AlertBanner variant="warning" title="Offline Demo Preview Active">
              This profile is running in client-side demo mode without a backend JWT. Protected
              endpoints (<span className="code-chip">/api/v1/documents</span>,{' '}
              <span className="code-chip">/api/v1/admin/*</span>) require signing in via{' '}
              <Link to="/login" style={{ textDecoration: 'underline', fontWeight: 600 }}>
                Login
              </Link>
              .
            </AlertBanner>
          )}

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <UserCircle2 size={18} color="#155eef" />
                  <span>Account Information</span>
                </h2>
                <StatusBadge
                  tone={user.authMode === 'demo_session' ? 'warning' : 'ok'}
                  label={
                    user.authMode === 'demo_session'
                      ? 'Demo Session'
                      : verifiedJwtUser
                        ? 'JWT Verified (/auth/me)'
                        : 'Authenticated JWT'
                  }
                />
              </div>

              <div className="profile-info-list">
                <div className="profile-info-row">
                  <span className="profile-info-label">
                    <UserCircle2 size={15} /> Display Name
                  </span>
                  <span className="profile-info-value">{user.displayName}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">
                    <Mail size={15} /> Email
                  </span>
                  <span className="profile-info-value">{user.email}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">
                    <Shield size={15} /> Role
                  </span>
                  <span className="code-chip">{user.role}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">
                    <Building2 size={15} /> Organization ID
                  </span>
                  <span className="profile-info-value">{user.organizationId || 'Personal Holder'}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">
                    <KeyRound size={15} /> Created
                  </span>
                  <span className="profile-info-value">{formatDisplayDate(user.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <KeyRound size={18} color="#155eef" />
                  <span>Vault Activity Summary</span>
                </h2>
              </div>

              <div className="grid-2" style={{ marginBottom: 16 }}>
                <div className="sub-metric-box">
                  <div className="stat-label">Total Records</div>
                  <div className="sub-metric-value">{dashboardMetrics.total}</div>
                </div>
                <div className="sub-metric-box">
                  <div className="stat-label">Verified</div>
                  <div className="sub-metric-value">{dashboardMetrics.verified}</div>
                </div>
                <div className="sub-metric-box">
                  <div className="stat-label">Pending</div>
                  <div className="sub-metric-value">{dashboardMetrics.pending}</div>
                </div>
                <div className="sub-metric-box">
                  <div className="stat-label">Rejected</div>
                  <div className="sub-metric-value">{dashboardMetrics.rejected}</div>
                </div>
              </div>

              <div className="page-actions">
                <Link to="/documents" className="btn btn-primary btn-sm">
                  Submit Document
                </Link>
                {user.role === 'admin' && (
                  <Link to="/admin" className="btn btn-secondary btn-sm">
                    Open Admin Portal
                  </Link>
                )}
                <button type="button" className="btn btn-danger-outline btn-sm" onClick={handleLogout}>
                  <LogOut size={14} />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Shield size={18} color="#155eef" />
            <span>Backend Auth Integration Status</span>
          </h2>
          <StatusBadge
            tone={authStatus?.status === 'active_jwt_hs256' ? 'ok' : 'prepared'}
            label={authStatus ? authStatus.status : 'Awaiting Backend Connection'}
          />
        </div>
        <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
          {authStatus?.notes ??
            'Connect the backend server to inspect live JWT authentication configuration from GET /api/v1/auth/status.'}
        </p>
      </div>
    </>
  );
};
