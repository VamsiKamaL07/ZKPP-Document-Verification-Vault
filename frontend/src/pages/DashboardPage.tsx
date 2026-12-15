import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  FileKey2,
  Files,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { VerificationStatusBadge } from '../components/VerificationStatusBadge';
import { useVault } from '../context/VaultContext';
import { getConfiguredApiBaseUrl } from '../services/apiClient';
import { HealthResponseData } from '../types/api';
import { formatDisplayDate, getCredentialCategoryLabel } from '../utils/documentValidation';

interface DashboardPageProps {
  health: HealthResponseData | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  health,
  loading,
  error,
  onRefresh
}) => {
  const { user, submissions, dashboardMetrics } = useVault();
  const dbStatus = health?.database.status ?? 'disconnected';
  const kmsProvider = health?.securityReadiness.csfle.kms.provider ?? 'unconfigured';
  const recentActivity = submissions.slice(0, 5);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user ? `Welcome back, ${user.displayName}` : 'Credential Vault Dashboard'}
          </h1>
          <p className="page-description">
            Overview of submitted credentials, verification outcomes, and live backend readiness.
          </p>
        </div>

        <div className="page-actions">
          <Link to="/documents" className="btn btn-primary">
            <FileKey2 size={15} />
            <span>Submit Document</span>
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>{loading ? 'Refreshing...' : 'Refresh Health'}</span>
          </button>
        </div>
      </div>

      <AlertBanner variant="info" title="Temporary Demo Metrics Active">
        Document counts and recent verification records below use isolated client-side demo data
        (plus any documents you stage in this session) because{' '}
        <span className="code-chip">GET /api/v1/documents</span> and{' '}
        <span className="code-chip">GET /api/v1/verifications/requests</span> are awaiting backend
        implementation.
      </AlertBanner>

      <div className="grid-4">
        <StatCard
          label="Total Submitted"
          value={dashboardMetrics.total}
          icon={<Files size={18} />}
          accent="blue"
          caption="Demo + local staged records"
        />
        <StatCard
          label="Pending Requests"
          value={dashboardMetrics.pending}
          icon={<Clock size={18} />}
          accent="amber"
          caption="Awaiting ZKP / review"
        />
        <StatCard
          label="Approved Documents"
          value={dashboardMetrics.verified}
          icon={<CheckCircle2 size={18} />}
          accent="green"
          caption="Verified credentials"
        />
        <StatCard
          label="Rejected Documents"
          value={dashboardMetrics.rejected}
          icon={<XCircle size={18} />}
          accent="red"
          caption="Requires resubmission"
        />
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Clock size={18} color="#155eef" />
            <span>Recent Verification Activity</span>
          </h2>
          <Link to="/verification-status" className="btn btn-secondary btn-sm">
            <span>View All Statuses</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference ID</th>
                <th>Category</th>
                <th>Issuer</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {recentActivity.map((item) => (
                <tr key={item.referenceId}>
                  <td>
                    <span className="code-chip">{item.referenceId}</span>
                  </td>
                  <td>{getCredentialCategoryLabel(item.credentialCategory)}</td>
                  <td>{item.issuerName}</td>
                  <td>{formatDisplayDate(item.submittedAt)}</td>
                  <td>
                    <VerificationStatusBadge status={item.status} />
                  </td>
                  <td style={{ color: '#475569' }}>{item.verificationResult}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {error && (
        <AlertBanner variant="warning" title="Live Backend Health Telemetry Unavailable">
          Backend API unreachable at <span className="code-chip">{getConfiguredApiBaseUrl()}</span>{' '}
          ({error}). Start the backend with <span className="code-chip">npm run dev:backend</span>{' '}
          to inspect live readiness telemetry.
        </AlertBanner>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldCheck size={18} color="#155eef" />
            <span>Live Backend Architecture Telemetry</span>
          </h2>
          <StatusBadge
            tone={health ? 'ok' : 'warning'}
            label={health ? `API v${health.version} (${health.environment})` : 'API Offline'}
          />
        </div>

        <div className="grid-4" style={{ marginBottom: 16 }}>
          <div className="sub-metric-box">
            <div className="stat-label">API Server</div>
            <div className="sub-metric-value">{health ? 'Online' : 'Offline'}</div>
            <StatusBadge
              tone={health ? 'ok' : 'warning'}
              label={health ? 'Connected' : 'Not connected'}
            />
          </div>

          <div className="sub-metric-box">
            <div className="stat-label">MongoDB</div>
            <div className="sub-metric-value" style={{ textTransform: 'capitalize' }}>
              {dbStatus}
            </div>
            <StatusBadge
              tone={dbStatus === 'connected' ? 'ok' : 'warning'}
              label={dbStatus === 'connected' ? 'Connected' : 'Awaiting MongoDB URI'}
            />
          </div>

          <div className="sub-metric-box">
            <div className="stat-label">CSFLE &amp; KMS</div>
            <div className="sub-metric-value" style={{ textTransform: 'uppercase' }}>
              {kmsProvider}
            </div>
            <StatusBadge tone="prepared" label="Schema Prepared" />
          </div>

          <div className="sub-metric-box">
            <div className="stat-label">ZKP Engine</div>
            <div className="sub-metric-value">Circom / SnarkJS</div>
            <StatusBadge tone="prepared" label="Contract Prepared" />
          </div>
        </div>

        <div className="notice-banner">
          <Database size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>System Boundary:</strong> Backend{' '}
            <span className="code-chip">GET /api/v1/health</span> and{' '}
            <span className="code-chip">GET /api/v1/documents/csfle-status</span> are live.
            Encrypted upload persistence and ZKP proof verification remain reserved for Phases 3–4.
          </div>
        </div>
      </div>
    </>
  );
};
