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
import { fetchAuthArchitectureStatus } from '../services/apiClient';
import { AuthArchitectureStatusData } from '../types/api';
import { formatDisplayDate } from '../utils/documentValidation';

export const ProfilePage: React.FC = () => {
  const { user, startDemoSession, logout, dashboardMetrics } = useVault();
  const navigate = useNavigate();
  const [authStatus, setAuthStatus] = useState<AuthArchitectureStatusData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAuthArchitectureStatus(controller.signal)
      .then((data) => setAuthStatus(data))
      .catch(() => setAuthStatus(null));

    return () => controller.abort();
  }, []);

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
            Account details, session mode, and authentication integration readiness.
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
            You are currently browsing in guest preview mode. Sign in with your account or start a
            temporary demo session to populate profile details.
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
              Start Temporary Demo Session
            </button>
          </div>
        </div>
      ) : (
        <>
          {user.authMode === 'demo_session' && (
            <AlertBanner variant="warning" title="Temporary Demo Session Active">
              This profile is running in client-side demo mode. Backend JWT issuance and{' '}
              <span className="code-chip">GET /api/v1/auth/me</span> verification remain pending
              until Vamsi implements authentication endpoints.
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
                  label={user.authMode === 'demo_session' ? 'Demo Session' : 'Authenticated'}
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
                    <KeyRound size={15} /> Session Created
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
                  <div className="stat-label">Total Staged / Demo</div>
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
            <span>Backend Auth Integration Readiness</span>
          </h2>
          <StatusBadge
            tone="prepared"
            label={authStatus ? authStatus.status : 'Awaiting Backend Connection'}
          />
        </div>
        <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
          {authStatus?.notes ??
            'Connect the backend server to inspect live JWT/OIDC authentication configuration from GET /api/v1/auth/status.'}
        </p>
      </div>
    </>
  );
};
