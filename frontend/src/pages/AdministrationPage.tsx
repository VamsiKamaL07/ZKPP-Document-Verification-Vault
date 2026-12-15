import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Ban,
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  ApiClientError,
  createApprovalRequest,
  fetchAdminOverview,
  fetchAdminUsers,
  fetchAdminVerificationLogs,
  fetchApprovalRequests,
  fetchAuditRecords,
  fetchCredentialsRegistry,
  registerCredentialInRegistry,
  revokeCredentialInRegistry,
  submitApprovalDecision,
  updateAdminUser,
  verifyAuditChain
} from '../services/apiClient';
import {
  AdminManagedUser,
  AdminOverviewData,
  AdminVerificationLogEntry,
  ApprovalRequestItem,
  AuditChainVerificationData,
  AuditRecordItem,
  CredentialRegistryRecord,
  HealthResponseData,
  UserRole
} from '../types/api';
import { formatDisplayDate } from '../utils/documentValidation';

interface AdministrationPageProps {
  health: HealthResponseData | null;
}

type AdminTab = 'overview' | 'logs' | 'users' | 'governance';

export const AdministrationPage: React.FC<AdministrationPageProps> = ({ health }) => {
  const { user, accessToken, isDemoMode } = useVault();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // Admin Overview & Logs
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [logs, setLogs] = useState<AdminVerificationLogEntry[]>([]);
  const [logStatusFilter, setLogStatusFilter] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Users
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Governance: Credentials, Approvals, Audit Chain
  const [credentials, setCredentials] = useState<CredentialRegistryRecord[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>([]);
  const [auditRecords, setAuditRecords] = useState<AuditRecordItem[]>([]);
  const [auditChainCheck, setAuditChainCheck] = useState<AuditChainVerificationData | null>(null);

  // New credential / revoke / approval forms
  const [newCredId, setNewCredId] = useState('');
  const [newCredHolderRef, setNewCredHolderRef] = useState('');
  const [newCredType, setNewCredType] = useState<
    'age_eligibility' | 'numeric_threshold' | 'accreditation' | 'identity_attribute'
  >('age_eligibility');
  const [newCredExpires, setNewCredExpires] = useState('2027-12-31');
  const [revokeReasons, setRevokeReasons] = useState<Record<string, string>>({});

  const [newApprovalTargetId, setNewApprovalTargetId] = useState('');
  const [newApprovalApprovers, setNewApprovalApprovers] = useState('');

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    variant: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // RBAC test state for non-admin users to inspect live backend 401/403 enforcement
  const [rbacProbeResult, setRbacProbeResult] = useState<string | null>(null);

  const kms = health?.securityReadiness.csfle.kms;
  const isAdminAuthenticated = !isDemoMode && Boolean(accessToken) && user?.role === 'admin';
  const isVerifierOrAdmin =
    !isDemoMode && Boolean(accessToken) && (user?.role === 'admin' || user?.role === 'verifier');

  const loadAdminData = useCallback(async () => {
    if (!accessToken || user?.role !== 'admin') {
      return;
    }
    setLoading(true);
    setApiError(null);
    try {
      const [overviewRes, logsRes, usersRes, credsRes, approvalsRes, auditRes] = await Promise.all([
        fetchAdminOverview(accessToken),
        fetchAdminVerificationLogs(accessToken, {
          status: logStatusFilter || undefined,
          search: logSearch.trim() || undefined
        }),
        fetchAdminUsers(accessToken, {
          role: userRoleFilter || undefined,
          search: userSearch.trim() || undefined
        }),
        fetchCredentialsRegistry(accessToken),
        fetchApprovalRequests(accessToken),
        fetchAuditRecords(accessToken, 25)
      ]);
      setOverview(overviewRes);
      setLogs(logsRes.logs);
      setUsers(usersRes.users);
      setCredentials(credsRes.credentials);
      setApprovals(approvalsRes.requests);
      setAuditRecords(auditRes.records);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setApiError(`${err.statusCode} ${err.code}: ${err.message}`);
      } else {
        setApiError(err instanceof Error ? err.message : 'Failed to load administrative data');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, user?.role, logStatusFilter, logSearch, userRoleFilter, userSearch]);

  useEffect(() => {
    if (isAdminAuthenticated) {
      void loadAdminData();
    }
  }, [isAdminAuthenticated, loadAdminData]);

  const handleProbeBackendRbac = async () => {
    setRbacProbeResult(null);
    try {
      await fetchAdminOverview(accessToken ?? '');
      setRbacProbeResult('200 OK: Admin access granted');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRbacProbeResult(`Backend Rejected Request -> HTTP ${err.statusCode} (${err.code}): ${err.message}`);
      } else {
        setRbacProbeResult('Backend unreachable');
      }
    }
  };

  const handleUserRoleChange = async (targetUserId: string, newRole: UserRole) => {
    if (!accessToken) return;
    setUpdatingUserId(targetUserId);
    setActionBanner(null);
    try {
      await updateAdminUser(targetUserId, { role: newRole }, accessToken);
      setActionBanner({
        variant: 'success',
        text: `Updated user role to "${newRole}" and recorded event in SHA-256 audit chain.`
      });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Role update failed'
      });
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleUserStatusChange = async (
    targetUserId: string,
    newStatus: 'active' | 'pending' | 'suspended'
  ) => {
    if (!accessToken) return;
    setUpdatingUserId(targetUserId);
    setActionBanner(null);
    try {
      await updateAdminUser(targetUserId, { status: newStatus }, accessToken);
      setActionBanner({
        variant: 'success',
        text: `Updated account status to "${newStatus}" and logged audit event.`
      });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Status update failed'
      });
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleVerifyAuditChain = async () => {
    if (!accessToken) return;
    setActionBanner(null);
    try {
      const res = await verifyAuditChain(accessToken);
      setAuditChainCheck(res);
      setActionBanner({
        variant: res.valid ? 'success' : 'error',
        text: res.valid
          ? `Audit chain verified (${res.checkedCount} records intact, latest hash ${res.latestHash.slice(0, 14)}...)`
          : `Audit chain tampering detected at sequence #${res.brokenAtSequence}`
      });
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Audit check failed'
      });
    }
  };

  const handleRegisterCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newCredId.trim() || !newCredHolderRef.trim()) return;
    setActionBanner(null);
    try {
      await registerCredentialInRegistry(
        {
          credentialId: newCredId.trim(),
          holderRef: newCredHolderRef.trim(),
          credentialType: newCredType,
          expiresAt: new Date(`${newCredExpires}T23:59:59.000Z`).toISOString()
        },
        accessToken
      );
      setNewCredId('');
      setNewCredHolderRef('');
      setActionBanner({ variant: 'success', text: 'Credential registered in revocation registry.' });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Registration failed'
      });
    }
  };

  const handleRevokeCredential = async (credentialId: string) => {
    if (!accessToken) return;
    const reason = (revokeReasons[credentialId] || 'Revoked by vault administrator').trim();
    setActionBanner(null);
    try {
      await revokeCredentialInRegistry(credentialId, reason, accessToken);
      setActionBanner({
        variant: 'success',
        text: `Credential ${credentialId} revoked and recorded in audit log.`
      });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Revocation failed'
      });
    }
  };

  const handleCreateApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newApprovalTargetId.trim()) return;
    const approverList = newApprovalApprovers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setActionBanner(null);
    try {
      await createApprovalRequest(
        {
          actionType: 'CREDENTIAL_REVOKE',
          targetResourceType: 'CredentialRevocation',
          targetResourceId: newApprovalTargetId.trim(),
          proposedChanges: { reason: 'Multi-party governance revocation' },
          requiredApprovals: 2,
          authorizedApprovers: approverList
        },
        accessToken
      );
      setNewApprovalTargetId('');
      setNewApprovalApprovers('');
      setActionBanner({
        variant: 'success',
        text: 'Multi-party approval request created (requires 2 distinct approvers).'
      });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Creation failed'
      });
    }
  };

  const handleApprovalDecision = async (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!accessToken) return;
    setActionBanner(null);
    try {
      await submitApprovalDecision(requestId, { decision }, accessToken);
      setActionBanner({
        variant: 'success',
        text: `Recorded "${decision}" decision on ${requestId}.`
      });
      await loadAdminData();
    } catch (err) {
      setActionBanner({
        variant: 'error',
        text: err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Decision failed'
      });
    }
  };

  if (!isAdminAuthenticated) {
    return (
      <>
        <div className="page-header">
          <div>
            <h1 className="page-title">Vault Administration &amp; RBAC</h1>
            <p className="page-description">
              Restricted portal for administrators to audit verification logs, manage roles, and
              enforce governance controls.
            </p>
          </div>
          <StatusBadge tone="error" label="Admin Role Required" />
        </div>

        <AlertBanner variant="error" title="Access Denied — Administrator Privileges Required">
          {isDemoMode
            ? 'You are not signed in with an authenticated Administrator JWT. Backend administrative endpoints (/api/v1/admin/*) enforce strict Bearer JWT + role="admin" authorization.'
            : `Your current role "${user?.role ?? 'guest'}" does not have permission to access the Administration Portal. Only users with role "admin" may inspect system-wide verification logs or manage roles.`}
        </AlertBanner>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Lock size={18} color="#155eef" />
                <span>Backend RBAC Enforcement Check</span>
              </h2>
              <StatusBadge
                tone={isVerifierOrAdmin ? 'prepared' : 'error'}
                label={user ? `Role: ${user.role}` : 'Unauthenticated'}
              />
            </div>
            <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
              Verify directly against the Express API that <span className="code-chip">GET /api/v1/admin/overview</span>{' '}
              rejects unauthenticated or non-admin requests with HTTP{' '}
              <span className="code-chip">401</span> / <span className="code-chip">403</span>.
            </p>
            <div className="page-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleProbeBackendRbac()}
              >
                <ShieldAlert size={15} />
                <span>Test Backend Admin Route</span>
              </button>
              <Link to="/login" className="btn btn-primary">
                <span>Sign In as Admin</span>
              </Link>
            </div>
            {rbacProbeResult && (
              <div style={{ marginTop: 12 }}>
                <AlertBanner variant="warning" title="Live Backend Authorization Response">
                  {rbacProbeResult}
                </AlertBanner>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <KeyRound size={18} color="#155eef" />
                <span>External KMS &amp; CSFLE Status</span>
              </h2>
              <StatusBadge
                tone={kms?.configured ? 'ok' : 'warning'}
                label={kms ? kms.provider.toUpperCase() : 'UNKNOWN'}
              />
            </div>
            <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
              {kms?.notes ??
                'Connect to the backend API to inspect current KMS and CSFLE readiness flags.'}
            </p>
          </div>
        </div>
      </>
    );
  }

  const metrics = overview?.metrics;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Vault Administration Portal</h1>
          <p className="page-description">
            Role-protected governance dashboard for verification logs, user RBAC, revocation
            registry, multi-party approvals, and SHA-256 audit verification.
          </p>
        </div>

        <div className="page-actions">
          <StatusBadge tone="ok" label={`Admin: ${user.displayName}`} />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadAdminData()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>{loading ? 'Refreshing...' : 'Refresh Portal'}</span>
          </button>
        </div>
      </div>

      {apiError && (
        <AlertBanner variant="error" title="Admin API Error">
          {apiError}
        </AlertBanner>
      )}

      {actionBanner && (
        <AlertBanner variant={actionBanner.variant}>{actionBanner.text}</AlertBanner>
      )}

      <div className="filter-pills" role="tablist" aria-label="Admin Portal Sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className={`filter-pill ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Activity size={14} />
          <span>Overview &amp; Security</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'logs'}
          className={`filter-pill ${activeTab === 'logs' ? 'active' : ''}`}
          onClick={() => setActiveTab('logs')}
        >
          <ClipboardList size={14} />
          <span>Verification Logs ({logs.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          className={`filter-pill ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          <Users size={14} />
          <span>User &amp; Role Management ({users.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'governance'}
          className={`filter-pill ${activeTab === 'governance' ? 'active' : ''}`}
          onClick={() => setActiveTab('governance')}
        >
          <Shield size={14} />
          <span>Revocation, Approvals &amp; Audit</span>
        </button>
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="grid-4">
            <StatCard
              label="Registered Users"
              value={metrics?.totalUsers ?? 0}
              icon={<Users size={18} />}
              accent="blue"
              caption="Holder, Verifier & Admin accounts"
            />
            <StatCard
              label="Total Requests"
              value={metrics?.totalVerificationRequests ?? 0}
              icon={<ClipboardList size={18} />}
              accent="blue"
              caption={`${metrics?.pendingRequests ?? 0} pending review`}
            />
            <StatCard
              label="Verified Proofs"
              value={metrics?.successfulVerifications ?? 0}
              icon={<CheckCircle2 size={18} />}
              accent="green"
              caption={`${metrics?.rejectedVerifications ?? 0} rejected`}
            />
            <StatCard
              label="Revoked & Expired"
              value={(metrics?.revokedCredentials ?? 0) + (metrics?.expiredCredentials ?? 0)}
              icon={<Ban size={18} />}
              accent="red"
              caption={`${metrics?.revokedCredentials ?? 0} revoked • ${metrics?.expiredCredentials ?? 0} expired`}
            />
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <KeyRound size={18} color="#155eef" />
                  <span>CSFLE &amp; External KMS Readiness</span>
                </h2>
                <StatusBadge
                  tone={kms?.configured ? 'ok' : 'warning'}
                  label={kms ? kms.provider.toUpperCase() : 'UNKNOWN'}
                />
              </div>
              <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
                {kms?.notes ?? 'Connect to inspect live KMS status.'}
              </p>
              <div style={{ fontSize: 13, color: '#334155', marginBottom: 10 }}>
                Total Documents: <strong>{metrics?.totalDocuments ?? 0}</strong> • CSFLE
                Encrypted: <strong>{metrics?.csfleEncryptedDocuments ?? 0}</strong>
              </div>
              {kms && kms.missingRequirements.length > 0 && (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontSize: 13,
                    color: '#475569',
                    lineHeight: 1.7
                  }}
                >
                  {kms.missingRequirements.map((reqItem) => (
                    <li key={reqItem}>{reqItem}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Clock size={18} color="#155eef" />
                  <span>Recent Security Activities</span>
                </h2>
                <StatusBadge tone="ok" label="SHA-256 Chain" />
              </div>
              {!overview || overview.recentSecurityActivities.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>
                  No security audit events recorded yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Event</th>
                        <th>Role</th>
                        <th>Resource</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.recentSecurityActivities.slice(0, 6).map((act) => (
                        <tr key={act.sequenceNumber}>
                          <td>
                            <span className="code-chip">#{act.sequenceNumber}</span>
                          </td>
                          <td style={{ fontWeight: 600, fontSize: 13 }}>{act.eventType}</td>
                          <td>
                            <span className="code-chip">{act.actorRole}</span>
                          </td>
                          <td style={{ fontSize: 12, color: '#475569' }}>
                            {act.resourceType}: {act.resourceId.slice(0, 18)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'logs' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <ClipboardList size={18} color="#155eef" />
              <span>Sanitized Verification Logs (Zero PII)</span>
            </h2>
            <StatusBadge tone="ok" label="PII Stripped" />
          </div>

          <div className="filter-toolbar">
            <div className="filter-pills">
              {['', 'requested', 'verified', 'rejected', 'expired'].map((st) => (
                <button
                  key={st || 'all'}
                  type="button"
                  className={`filter-pill ${logStatusFilter === st ? 'active' : ''}`}
                  onClick={() => setLogStatusFilter(st)}
                >
                  {st ? st : 'All'}
                </button>
              ))}
            </div>

            <div className="search-input-wrap">
              <Search size={16} className="search-input-icon" />
              <input
                type="search"
                className="form-input search-input"
                placeholder="Search Ref ID or claim type..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                aria-label="Search verification logs"
              />
            </div>
          </div>

          {logs.length === 0 ? (
            <EmptyState
              icon={<ClipboardList size={24} />}
              title="No verification logs found"
              description="No verification requests match the current filter."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference ID</th>
                    <th>Timestamp</th>
                    <th>Status</th>
                    <th>Public Proof Result</th>
                    <th>Credential Status</th>
                    <th>Audit Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((entry) => (
                    <tr key={entry.requestCode}>
                      <td>
                        <span className="code-chip">{entry.requestCode}</span>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                          {entry.claimType}
                        </div>
                      </td>
                      <td>{formatDisplayDate(entry.timestamp)}</td>
                      <td>
                        <StatusBadge
                          tone={
                            entry.status === 'verified'
                              ? 'ok'
                              : entry.status === 'rejected'
                                ? 'error'
                                : entry.status === 'expired'
                                  ? 'neutral'
                                  : 'warning'
                          }
                          label={entry.status}
                        />
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {entry.publicProofResult ? (
                          <div>
                            <strong>{entry.publicProofResult.circuitId}</strong> • Valid:{' '}
                            <span className="code-chip">
                              {String(entry.publicProofResult.cryptographicallyValid)}
                            </span>{' '}
                            • Satisfied:{' '}
                            <span className="code-chip">
                              {String(entry.publicProofResult.claimSatisfied)}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#64748b' }}>Awaiting proof</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge
                          tone={
                            entry.credentialStatus === 'active'
                              ? 'ok'
                              : entry.credentialStatus === 'revoked'
                                ? 'error'
                                : 'neutral'
                          }
                          label={entry.credentialStatus}
                        />
                      </td>
                      <td style={{ fontSize: 12 }}>
                        {entry.auditReference ? (
                          <div>
                            <span className="code-chip">#{entry.auditReference.sequenceNumber}</span>{' '}
                            <span className="code-chip">
                              {entry.auditReference.entryHash.slice(0, 12)}...
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <UserCheck size={18} color="#155eef" />
              <span>User &amp; Role Management (RBAC)</span>
            </h2>
          </div>

          <div className="filter-toolbar">
            <div className="filter-pills">
              {['', 'holder', 'verifier', 'admin'].map((r) => (
                <button
                  key={r || 'all'}
                  type="button"
                  className={`filter-pill ${userRoleFilter === r ? 'active' : ''}`}
                  onClick={() => setUserRoleFilter(r)}
                >
                  {r ? r : 'All Roles'}
                </button>
              ))}
            </div>

            <div className="search-input-wrap">
              <Search size={16} className="search-input-icon" />
              <input
                type="search"
                className="form-input search-input"
                placeholder="Search name, email, or org..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                aria-label="Search users"
              />
            </div>
          </div>

          {users.length === 0 ? (
            <EmptyState
              icon={<Users size={24} />}
              title="No matching users"
              description="Adjust your role filter or search query."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Organization</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isSelf = u.id === user.id || u.id === user.userId;
                    return (
                      <tr key={u.id}>
                        <td style={{ fontWeight: 600, color: '#0c2d57' }}>
                          {u.displayName} {isSelf && <span className="code-chip">You</span>}
                        </td>
                        <td>{u.email}</td>
                        <td>{u.organizationId || '—'}</td>
                        <td>
                          <select
                            className="form-input"
                            style={{ padding: '5px 8px', width: 130 }}
                            value={u.role}
                            disabled={updatingUserId === u.id || isSelf}
                            onChange={(e) =>
                              void handleUserRoleChange(u.id, e.target.value as UserRole)
                            }
                            aria-label={`Change role for ${u.email}`}
                          >
                            <option value="holder">holder</option>
                            <option value="verifier">verifier</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="form-input"
                            style={{ padding: '5px 8px', width: 125 }}
                            value={u.status}
                            disabled={updatingUserId === u.id || isSelf}
                            onChange={(e) =>
                              void handleUserStatusChange(
                                u.id,
                                e.target.value as 'active' | 'pending' | 'suspended'
                              )
                            }
                            aria-label={`Change status for ${u.email}`}
                          >
                            <option value="active">active</option>
                            <option value="pending">pending</option>
                            <option value="suspended">suspended</option>
                          </select>
                        </td>
                        <td>{formatDisplayDate(u.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'governance' && (
        <div className="form-stack">
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Ban size={18} color="#155eef" />
                  <span>Credential Revocation Registry</span>
                </h2>
              </div>

              <form onSubmit={handleRegisterCredential} className="form-stack" style={{ marginBottom: 16 }}>
                <div className="grid-2">
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Credential ID (e.g. CRED-2026-01)"
                    value={newCredId}
                    onChange={(e) => setNewCredId(e.target.value)}
                    required
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Holder Ref (non-PII)"
                    value={newCredHolderRef}
                    onChange={(e) => setNewCredHolderRef(e.target.value)}
                    required
                  />
                </div>
                <div className="grid-2">
                  <select
                    className="form-input"
                    value={newCredType}
                    onChange={(e) =>
                      setNewCredType(
                        e.target.value as
                          | 'age_eligibility'
                          | 'numeric_threshold'
                          | 'accreditation'
                          | 'identity_attribute'
                      )
                    }
                  >
                    <option value="age_eligibility">age_eligibility</option>
                    <option value="numeric_threshold">numeric_threshold</option>
                    <option value="accreditation">accreditation</option>
                    <option value="identity_attribute">identity_attribute</option>
                  </select>
                  <input
                    type="date"
                    className="form-input"
                    value={newCredExpires}
                    onChange={(e) => setNewCredExpires(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Register Credential
                </button>
              </form>

              {credentials.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                  No registered credentials yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {credentials.map((cred) => (
                        <tr key={cred.credentialId}>
                          <td>
                            <span className="code-chip">{cred.credentialId}</span>
                            <div style={{ fontSize: 11, color: '#64748b' }}>
                              Exp: {formatDisplayDate(cred.expiresAt)}
                            </div>
                          </td>
                          <td>
                            <StatusBadge
                              tone={
                                (cred.effectiveStatus ?? cred.status) === 'active'
                                  ? 'ok'
                                  : (cred.effectiveStatus ?? cred.status) === 'revoked'
                                    ? 'error'
                                    : 'neutral'
                              }
                              label={cred.effectiveStatus ?? cred.status}
                            />
                          </td>
                          <td>
                            {cred.status !== 'revoked' ? (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <input
                                  type="text"
                                  className="form-input"
                                  style={{ padding: '4px 8px', fontSize: 12 }}
                                  placeholder="Revoke reason"
                                  value={revokeReasons[cred.credentialId] ?? ''}
                                  onChange={(e) =>
                                    setRevokeReasons((prev) => ({
                                      ...prev,
                                      [cred.credentialId]: e.target.value
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  className="btn btn-danger-outline btn-sm"
                                  onClick={() => void handleRevokeCredential(cred.credentialId)}
                                >
                                  Revoke
                                </button>
                              </div>
                            ) : (
                              <span style={{ fontSize: 12, color: '#991b1b' }}>
                                {cred.revocationReason}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Shield size={18} color="#155eef" />
                  <span>Multi-Party Authorization Quorum</span>
                </h2>
              </div>

              <form onSubmit={handleCreateApproval} className="form-stack" style={{ marginBottom: 16 }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Target Credential ID to Revoke"
                  value={newApprovalTargetId}
                  onChange={(e) => setNewApprovalTargetId(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Authorized approvers (comma-separated emails, min 2)"
                  value={newApprovalApprovers}
                  onChange={(e) => setNewApprovalApprovers(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Create 2-of-N Approval Request
                </button>
              </form>

              {approvals.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                  No multi-party approval requests queued.
                </p>
              ) : (
                <div className="form-stack">
                  {approvals.slice(0, 5).map((reqItem) => (
                    <div key={reqItem.requestId} className="sub-metric-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span className="code-chip">{reqItem.requestId}</span>
                        <StatusBadge
                          tone={
                            reqItem.status === 'executed' || reqItem.status === 'approved'
                              ? 'ok'
                              : reqItem.status === 'rejected'
                                ? 'error'
                                : 'warning'
                          }
                          label={reqItem.status}
                        />
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6, color: '#334155' }}>
                        {reqItem.actionType} on <span className="code-chip">{reqItem.targetResourceId}</span>{' '}
                        ({reqItem.approvals.filter((a) => a.decision === 'approved').length}/
                        {reqItem.requiredApprovals} approvals)
                      </div>
                      {reqItem.status === 'pending' && (
                        <div className="page-actions" style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handleApprovalDecision(reqItem.requestId, 'approved')}
                          >
                            <CheckCircle2 size={13} /> Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => void handleApprovalDecision(reqItem.requestId, 'rejected')}
                          >
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <ShieldCheckIcon />
                <span>SHA-256 Hash-Chain Audit Trail</span>
              </h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleVerifyAuditChain()}
              >
                Verify Entire Audit Chain
              </button>
            </div>

            {auditChainCheck && (
              <div style={{ marginBottom: 14 }}>
                <AlertBanner
                  variant={auditChainCheck.valid ? 'success' : 'error'}
                  title={
                    auditChainCheck.valid
                      ? 'Audit Hash Chain Verified Intact'
                      : 'Audit Chain Tampering Detected'
                  }
                >
                  Checked {auditChainCheck.checkedCount} record(s) • Latest Sequence #
                  {auditChainCheck.latestSequence} • Latest Hash:{' '}
                  <span className="code-chip">{auditChainCheck.latestHash}</span>
                </AlertBanner>
              </div>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Seq</th>
                    <th>Event Type</th>
                    <th>Actor Role</th>
                    <th>Resource</th>
                    <th>Entry Hash (SHA-256)</th>
                  </tr>
                </thead>
                <tbody>
                  {auditRecords.slice(0, 15).map((rec) => (
                    <tr key={rec.sequenceNumber}>
                      <td>
                        <span className="code-chip">#{rec.sequenceNumber}</span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{rec.eventType}</td>
                      <td>
                        <span className="code-chip">{rec.actorRole}</span>
                      </td>
                      <td>
                        {rec.resourceType}: {rec.resourceId}
                      </td>
                      <td>
                        <span className="code-chip">{rec.integrity.entryHash.slice(0, 20)}...</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const ShieldCheckIcon: React.FC = () => <Shield size={18} color="#155eef" />;
