import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardCheck,
  FileKey2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { VerificationStatusBadge } from '../components/VerificationStatusBadge';
import { useVault } from '../context/VaultContext';
import { ApiClientError, decryptAuthorizedDocument } from '../services/apiClient';
import { DocumentSubmissionRecord, VerificationStatusType } from '../types/api';
import {
  formatDisplayDate,
  formatFileSize,
  getCredentialCategoryLabel,
  getDocumentTypeLabel
} from '../utils/documentValidation';

type StatusFilter = 'All' | VerificationStatusType;

const STATUS_FILTERS: StatusFilter[] = ['All', 'Pending', 'Verified', 'Rejected', 'Expired'];

export const VerificationStatusPage: React.FC = () => {
  const {
    submissions,
    isDemoMode,
    accessToken,
    workspaceLoading,
    workspaceError,
    refreshWorkspaceData,
    resetDemoSubmissions
  } = useVault();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<DocumentSubmissionRecord | null>(null);
  const [decryptLoading, setDecryptLoading] = useState(false);
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [decryptedData, setDecryptedData] = useState<Record<string, unknown> | null>(null);

  const countsByStatus = useMemo(() => {
    return submissions.reduce(
      (acc, item) => {
        acc.All += 1;
        acc[item.status] += 1;
        return acc;
      },
      { All: 0, Pending: 0, Verified: 0, Rejected: 0, Expired: 0 } as Record<StatusFilter, number>
    );
  }, [submissions]);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      if (!matchesStatus) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        item.referenceId.toLowerCase().includes(query) ||
        item.issuerName.toLowerCase().includes(query) ||
        getCredentialCategoryLabel(item.credentialCategory).toLowerCase().includes(query) ||
        getDocumentTypeLabel(item.documentType).toLowerCase().includes(query)
      );
    });
  }, [submissions, statusFilter, searchQuery]);

  const handleSelectRow = (item: DocumentSubmissionRecord) => {
    setSelectedRecord(item);
    setDecryptError(null);
    setDecryptedData(null);
  };

  const handleAuthorizedDecrypt = async (docId: string) => {
    if (!accessToken) {
      return;
    }
    setDecryptLoading(true);
    setDecryptError(null);
    setDecryptedData(null);
    try {
      const res = await decryptAuthorizedDocument(docId, accessToken);
      setDecryptedData(res.decryptedFields);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setDecryptError(`${err.code}: ${err.message}`);
      } else {
        setDecryptError(err instanceof Error ? err.message : 'Decryption failed');
      }
    } finally {
      setDecryptLoading(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Verification Status</h1>
          <p className="page-description">
            Track submitted documents and ZKP verification requests across Pending, Verified,
            Rejected, and Expired lifecycle states.
          </p>
        </div>

        <div className="page-actions">
          <Link to="/documents" className="btn btn-primary">
            <FileKey2 size={15} />
            <span>Submit New Document</span>
          </Link>
          {isDemoMode ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                resetDemoSubmissions();
                setSelectedRecord(null);
              }}
            >
              <RotateCcw size={15} />
              <span>Reset Demo Data</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void refreshWorkspaceData()}
              disabled={workspaceLoading}
            >
              <RefreshCw size={15} />
              <span>{workspaceLoading ? 'Refreshing...' : 'Refresh Statuses'}</span>
            </button>
          )}
        </div>
      </div>

      {isDemoMode ? (
        <AlertBanner variant="info" title="Offline Demo Preview Records">
          Showing isolated client-side demo records.{' '}
          <Link to="/login" style={{ textDecoration: 'underline', fontWeight: 600 }}>
            Sign in
          </Link>{' '}
          to view persisted verification requests from{' '}
          <span className="code-chip">GET /api/v1/verifications/requests</span> and{' '}
          <span className="code-chip">GET /api/v1/documents</span>.
        </AlertBanner>
      ) : workspaceError ? (
        <AlertBanner variant="error" title="Backend Status Fetch Failed">
          {workspaceError}
        </AlertBanner>
      ) : null}

      <div className="card">
        <div className="filter-toolbar">
          <div className="filter-pills" role="tablist" aria-label="Filter by verification status">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={statusFilter === status}
                className={`filter-pill ${statusFilter === status ? 'active' : ''}`}
                onClick={() => setStatusFilter(status)}
              >
                <span>{status}</span>
                <span className="filter-pill-count">{countsByStatus[status]}</span>
              </button>
            ))}
          </div>

          <div className="search-input-wrap">
            <Search size={16} className="search-input-icon" />
            <input
              type="search"
              className="form-input search-input"
              placeholder="Search Reference ID, issuer, or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search verification records"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck size={24} />}
            title="No matching verification records"
            description="Adjust your status filter or search query, or submit a new document to start verification."
            action={
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setStatusFilter('All');
                  setSearchQuery('');
                }}
              >
                Clear Filters
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Document Reference ID</th>
                  <th>Document Category</th>
                  <th>Submission Date</th>
                  <th>Verification Status</th>
                  <th>Verification Result</th>
                  <th>Reason for Rejection</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((item) => {
                  const isSelected = selectedRecord?.referenceId === item.referenceId;
                  return (
                    <tr
                      key={`${item.source}-${item.referenceId}`}
                      className={`table-row-interactive ${isSelected ? 'table-row-selected' : ''}`}
                      onClick={() => handleSelectRow(item)}
                    >
                      <td>
                        <span className="code-chip">{item.referenceId}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0c2d57' }}>
                          {getCredentialCategoryLabel(item.credentialCategory)}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {getDocumentTypeLabel(item.documentType)} • {item.issuerName}
                        </div>
                      </td>
                      <td>{formatDisplayDate(item.submittedAt)}</td>
                      <td>
                        <VerificationStatusBadge status={item.status} />
                      </td>
                      <td style={{ color: '#334155', maxWidth: 260 }}>{item.verificationResult}</td>
                      <td style={{ maxWidth: 280 }}>
                        {item.status === 'Rejected' && item.rejectionReason ? (
                          <span className="rejection-reason-text">{item.rejectionReason}</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedRecord && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <ShieldAlert size={18} color="#155eef" />
              <span>Submission Details: {selectedRecord.referenceId}</span>
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <VerificationStatusBadge status={selectedRecord.status} />
              <StatusBadge
                tone={selectedRecord.source === 'backend_api' ? 'ok' : 'prepared'}
                label={
                  selectedRecord.source === 'backend_api'
                    ? 'MongoDB Persisted'
                    : selectedRecord.source === 'local_staged'
                      ? 'Local Staged'
                      : 'Demo Seed'
                }
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="sub-metric-box">
              <div className="stat-label">Document Category</div>
              <div className="sub-metric-value">
                {getCredentialCategoryLabel(selectedRecord.credentialCategory)}
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {getDocumentTypeLabel(selectedRecord.documentType)}
              </div>
            </div>

            <div className="sub-metric-box">
              <div className="stat-label">Issuing Organization</div>
              <div className="sub-metric-value">{selectedRecord.issuerName}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Submitted {formatDisplayDate(selectedRecord.submittedAt)}
              </div>
            </div>

            <div className="sub-metric-box">
              <div className="stat-label">File / Commitment Metadata</div>
              <div className="sub-metric-value" style={{ fontSize: 14 }}>
                {selectedRecord.fileName}
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {selectedRecord.fileSizeBytes > 0
                  ? formatFileSize(selectedRecord.fileSizeBytes)
                  : 'ZKP Request'}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14, fontSize: 14, color: '#334155', lineHeight: 1.6 }}>
            <strong>Description:</strong> {selectedRecord.description}
          </div>

          {selectedRecord.csfleEnabled && selectedRecord.documentId && accessToken && (
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleAuthorizedDecrypt(selectedRecord.documentId!)}
                disabled={decryptLoading}
              >
                <Lock size={14} />
                <span>
                  {decryptLoading
                    ? 'Decrypting via CSFLE...'
                    : 'Authorized Client Decrypt (CSFLE)'}
                </span>
              </button>

              {decryptError && (
                <div style={{ marginTop: 10 }}>
                  <AlertBanner variant="error">{decryptError}</AlertBanner>
                </div>
              )}

              {decryptedData && (
                <div style={{ marginTop: 10 }}>
                  <AlertBanner variant="success" title="Decrypted in Authorized Owner Context">
                    <pre style={{ margin: '6px 0 0', fontSize: 12 }}>
                      {JSON.stringify(decryptedData, null, 2)}
                    </pre>
                  </AlertBanner>
                </div>
              )}
            </div>
          )}

          {selectedRecord.status === 'Rejected' && selectedRecord.rejectionReason && (
            <div style={{ marginTop: 14 }}>
              <AlertBanner variant="error" title="Rejection Reason">
                {selectedRecord.rejectionReason}
              </AlertBanner>
            </div>
          )}
        </div>
      )}
    </>
  );
};
