import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  FileKey2,
  Files,
  GitBranch,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { VerificationStatusBadge } from '../components/VerificationStatusBadge';
import { useVault } from '../context/VaultContext';
import { fetchIntegritySummary, getConfiguredApiBaseUrl } from '../services/apiClient';
import { HealthResponseData, IntegritySummaryData } from '../types/api';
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
  const {
    user,
    isDemoMode,
    submissions,
    dashboardMetrics,
    workspaceLoading,
    workspaceError,
    refreshWorkspaceData
  } = useVault();
  const [integritySummary, setIntegritySummary] = useState<IntegritySummaryData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchIntegritySummary(controller.signal)
      .then((data) => setIntegritySummary(data))
      .catch(() => setIntegritySummary(null));
    return () => controller.abort();
  }, []);

  const dbStatus = health?.database.status ?? 'disconnected';
  const kmsProvider = health?.securityReadiness.csfle.kms.provider ?? 'unconfigured';
  const recentActivity = submissions.slice(0, 6);

  const handleRefreshAll = () => {
    onRefresh();
    void refreshWorkspaceData();
    fetchIntegritySummary()
      .then((data) => setIntegritySummary(data))
      .catch(() => setIntegritySummary(null));
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user ? `Welcome back, ${user.displayName}` : 'Credential Vault Dashboard'}
          </h1>
          <p className="page-description">
            Overview of submitted credentials, ZKP verification outcomes, Merkle integrity, and
            live backend readiness.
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
            onClick={handleRefreshAll}
            disabled={loading || workspaceLoading}
          >
            <RefreshCw size={15} />
            <span>{loading || workspaceLoading ? 'Refreshing...' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {isDemoMode ? (
        <AlertBanner variant="info" title="Offline Demo Preview Mode">
          You are viewing isolated client-side demo records.{' '}
          <Link to="/login" style={{ textDecoration: 'underline', fontWeight: 600 }}>
            Sign in with a registered account
          </Link>{' '}
          to load live persisted records from <span className="code-chip">GET /api/v1/documents</span>{' '}
          and <span className="code-chip">GET /api/v1/verifications/requests</span>.
        </AlertBanner>
      ) : workspaceError ? (
        <AlertBanner variant="error" title="Unable to Load Backend Workspace Records">
          {workspaceError}
        </AlertBanner>
      ) : null}

      <div className="grid-4">
        <StatCard
          label="Total Records"
          value={dashboardMetrics.total}
          icon={<Files size={18} />}
          accent="blue"
          caption={isDemoMode ? 'Demo + local staged' : 'Persisted in MongoDB'}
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
          caption="Declined or revoked"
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

        {recentActivity.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
            No documents or verification requests recorded yet. Submit a document or generate a ZKP
            verification proof to get started.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference ID</th>
                  <th>Category</th>
                  <th>Issuer / Credential</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {recentActivity.map((item) => (
                  <tr key={`${item.source}-${item.referenceId}`}>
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
        )}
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
            <span>Live Backend &amp; Cryptographic Telemetry</span>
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
            <StatusBadge
              tone={health?.securityReadiness.csfle.kms.csfleActive ? 'ok' : 'prepared'}
              label={
                health?.securityReadiness.csfle.kms.csfleActive
                  ? 'CSFLE Active'
                  : 'KMS Unconfigured'
              }
            />
          </div>

          <div className="sub-metric-box">
            <div className="stat-label">Merkle Ledger</div>
            <div className="sub-metric-value">
              {integritySummary ? `${integritySummary.totalDocuments} Anchored` : 'SHA-256'}
            </div>
            <StatusBadge
              tone={integritySummary ? 'ok' : 'prepared'}
              label={
                integritySummary
                  ? `Tree v${integritySummary.latestTreeVersion}`
                  : 'Merkle Service Ready'
              }
            />
          </div>
        </div>

        <div className="notice-banner">
          {integritySummary?.latestMerkleRoot ? (
            <>
              <GitBranch size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Latest Merkle Root (v{integritySummary.latestTreeVersion}):</strong>{' '}
                <span className="code-chip">{integritySummary.latestMerkleRoot}</span>
              </div>
            </>
          ) : (
            <>
              <Database size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Live Security Stack:</strong> JWT HS256 Auth, Groth16 Circom/SnarkJS ZKP
                verification, SHA-256 hash-chain audit logging, Merkle ledger, and MongoDB
                ClientEncryption CSFLE are integrated.
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};
