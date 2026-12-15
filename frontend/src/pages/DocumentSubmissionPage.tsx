import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileImage,
  FileText,
  FileUp,
  GitBranch,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  ApiClientError,
  fetchDocumentCsfleStatus,
  submitDocumentWithBackend,
  verifyDocumentMerkleIntegrity
} from '../services/apiClient';
import {
  CredentialCategory,
  CsflePreparationStatusData,
  DocumentSubmissionRecord,
  DocumentType,
  IntegrityVerificationResult
} from '../types/api';
import {
  computeFileSha256Hex,
  CREDENTIAL_CATEGORY_OPTIONS,
  DOCUMENT_TYPE_OPTIONS,
  formatFileSize,
  generateDocumentReferenceId,
  getCredentialCategoryLabel,
  getDocumentTypeLabel,
  validateSelectedDocumentFile
} from '../utils/documentValidation';

interface SubmissionFormErrors {
  file?: string;
  issuerName?: string;
  description?: string;
  acknowledged?: string;
}

export const DocumentSubmissionPage: React.FC = () => {
  const { accessToken, isDemoMode, addSubmission, refreshWorkspaceData } = useVault();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileSha256, setFileSha256] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [documentType, setDocumentType] = useState<DocumentType>('accreditation_certificate');
  const [credentialCategory, setCredentialCategory] =
    useState<CredentialCategory>('professional_accreditation');
  const [issuerName, setIssuerName] = useState('');
  const [description, setDescription] = useState('');
  const [anchorInMerkleLedger, setAnchorInMerkleLedger] = useState(true);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);

  // Optional CSFLE fields (encrypted via MongoDB ClientEncryption only when KMS is configured)
  const [includeCsfleFields, setIncludeCsfleFields] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  const [errors, setErrors] = useState<SubmissionFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedRecord, setConfirmedRecord] = useState<DocumentSubmissionRecord | null>(null);
  const [csfleStatus, setCsfleStatus] = useState<CsflePreparationStatusData | null>(null);

  // Merkle Integrity verification tool
  const [verifyDocId, setVerifyDocId] = useState('');
  const [verifyCandidateHash, setVerifyCandidateHash] = useState('');
  const [verifyingIntegrity, setVerifyingIntegrity] = useState(false);
  const [integrityResult, setIntegrityResult] = useState<IntegrityVerificationResult | null>(null);
  const [integrityError, setIntegrityError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchDocumentCsfleStatus(controller.signal)
      .then((data) => setCsfleStatus(data))
      .catch(() => setCsfleStatus(null));

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      setFileSha256(null);
      return;
    }

    let cancelled = false;
    computeFileSha256Hex(selectedFile)
      .then((hash) => {
        if (!cancelled) {
          setFileSha256(hash);
          setVerifyCandidateHash(hash);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFileSha256(null);
        }
      });

    const isImage = selectedFile.type.startsWith('image/');
    const isPdf =
      selectedFile.type === 'application/pdf' ||
      selectedFile.name.toLowerCase().endsWith('.pdf');

    if (!isImage && !isPdf) {
      setPreviewUrl(null);
      return () => {
        cancelled = true;
      };
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const applySelectedFile = useCallback((file: File | null) => {
    if (!file) {
      return;
    }

    const validation = validateSelectedDocumentFile(file);
    if (!validation.valid) {
      setErrors((prev) => ({ ...prev, file: validation.error }));
      return;
    }

    setErrors((prev) => ({ ...prev, file: undefined }));
    setSubmitError(null);
    setSelectedFile(file);
    setConfirmedRecord(null);
  }, []);

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    applySelectedFile(file);
    event.target.value = '';
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setFileSha256(null);
    setErrors((prev) => ({ ...prev, file: undefined }));
  };

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    applySelectedFile(droppedFile);
  };

  const handleDropzoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpenFilePicker();
    }
  };

  const validateForm = (): boolean => {
    const nextErrors: SubmissionFormErrors = {};

    if (!selectedFile) {
      nextErrors.file = 'Please select or drop a document file (PDF, PNG, JPG, or WEBP).';
    } else {
      const fileCheck = validateSelectedDocumentFile(selectedFile);
      if (!fileCheck.valid) {
        nextErrors.file = fileCheck.error;
      }
    }

    const trimmedIssuer = issuerName.trim();
    if (trimmedIssuer.length < 2 || trimmedIssuer.length > 160) {
      nextErrors.issuerName = 'Issuing authority must be between 2 and 160 characters.';
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length < 10) {
      nextErrors.description =
        'Please enter a brief non-PII description (at least 10 characters) explaining the credential context.';
    } else if (trimmedDescription.length > 500) {
      nextErrors.description = 'Description cannot exceed 500 characters.';
    }

    if (!privacyAcknowledged) {
      nextErrors.acknowledged =
        'Please acknowledge the client-side preprocessing boundary before submitting.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validateForm() || !selectedFile) {
      return;
    }

    setSubmitting(true);

    try {
      const computedSha256 = fileSha256 ?? (await computeFileSha256Hex(selectedFile));

      if (!isDemoMode && accessToken) {
        const sensitivePayload = includeCsfleFields
          ? {
              ...(subjectName.trim() ? { subjectName: subjectName.trim() } : {}),
              ...(documentNumber.trim() ? { documentNumber: documentNumber.trim() } : {}),
              ...(dateOfBirth.trim() ? { dateOfBirth: dateOfBirth.trim() } : {})
            }
          : undefined;

        const res = await submitDocumentWithBackend(
          {
            documentType,
            credentialCategory,
            issuerName: issuerName.trim(),
            description: description.trim(),
            fileMetadata: {
              fileName: selectedFile.name,
              fileSizeBytes: selectedFile.size,
              fileMimeType: selectedFile.type || 'application/octet-stream'
            },
            sha256Commitment: computedSha256,
            anchorInMerkleLedger,
            sensitiveFields:
              sensitivePayload && Object.keys(sensitivePayload).length > 0
                ? sensitivePayload
                : undefined
          },
          accessToken
        );

        const persisted = res.document;
        const confirmed: DocumentSubmissionRecord = {
          referenceId: persisted.referenceCode,
          documentId: persisted._id,
          documentType: persisted.documentType,
          credentialCategory: persisted.credentialCategory,
          issuerName: persisted.issuerName,
          description: persisted.description || description.trim(),
          fileName: selectedFile.name,
          fileSizeBytes: selectedFile.size,
          fileMimeType: selectedFile.type || 'application/octet-stream',
          submittedAt: persisted.createdAt,
          status: 'Pending',
          verificationResult: persisted.encryptionMetadata.csfleEnabled
            ? `Persisted with MongoDB CSFLE (${persisted.encryptionMetadata.kmsProvider})`
            : 'Non-PII metadata & SHA-256 commitment persisted in MongoDB',
          sha256Commitment: persisted.sha256Commitment,
          merkleLeafHash: persisted.merkleLeafHash,
          csfleEnabled: persisted.encryptionMetadata.csfleEnabled,
          encryptedFieldNames: persisted.encryptedFieldNames,
          source: 'backend_api'
        };

        setVerifyDocId(persisted.referenceCode);
        setVerifyCandidateHash(persisted.sha256Commitment);
        setConfirmedRecord(confirmed);
        await refreshWorkspaceData();
      } else {
        const stagedRecord: DocumentSubmissionRecord = {
          referenceId: generateDocumentReferenceId(),
          documentType,
          credentialCategory,
          issuerName: issuerName.trim(),
          description: description.trim(),
          fileName: selectedFile.name,
          fileSizeBytes: selectedFile.size,
          fileMimeType: selectedFile.type || 'application/octet-stream',
          submittedAt: new Date().toISOString(),
          status: 'Pending',
          verificationResult:
            'Staged in offline demo preview (sign in to persist to MongoDB & Merkle ledger)',
          sha256Commitment: computedSha256,
          source: 'local_staged'
        };

        addSubmission(stagedRecord);
        setConfirmedRecord(stagedRecord);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(`${err.code}: ${err.message}`);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Document submission failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyIntegrity = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntegrityError(null);
    setIntegrityResult(null);

    if (!verifyDocId.trim() || !/^[a-f0-9]{64}$/i.test(verifyCandidateHash.trim())) {
      setIntegrityError('Provide a valid Document Reference ID and 64-char SHA-256 hex digest.');
      return;
    }

    setVerifyingIntegrity(true);
    try {
      const result = await verifyDocumentMerkleIntegrity(
        {
          documentId: verifyDocId.trim(),
          candidateDocumentHash: verifyCandidateHash.trim()
        },
        accessToken ?? undefined
      );
      setIntegrityResult(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setIntegrityError(`${err.code}: ${err.message}`);
      } else {
        setIntegrityError(err instanceof Error ? err.message : 'Integrity verification failed');
      }
    } finally {
      setVerifyingIntegrity(false);
    }
  };

  const handleStartAnother = () => {
    setSelectedFile(null);
    setFileSha256(null);
    setIssuerName('');
    setDescription('');
    setSubjectName('');
    setDocumentNumber('');
    setDateOfBirth('');
    setPrivacyAcknowledged(false);
    setErrors({});
    setSubmitError(null);
    setConfirmedRecord(null);
  };

  const isImageFile = Boolean(selectedFile && selectedFile.type.startsWith('image/'));
  const isPdfFile = Boolean(
    selectedFile &&
      (selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf'))
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document Submission &amp; Preprocessing</h1>
          <p className="page-description">
            Validate files locally, compute SHA-256 commitments in-browser, anchor integrity in the
            Merkle ledger, and protect confidential fields via MongoDB CSFLE.
          </p>
        </div>
        <StatusBadge
          tone={csfleStatus?.status === 'active' ? 'ok' : 'prepared'}
          label={
            csfleStatus?.status === 'active'
              ? `CSFLE Active (${csfleStatus.kms.provider})`
              : 'Local Hashing + Non-PII Metadata Ready'
          }
        />
      </div>

      <AlertBanner variant="info" title="Privacy &amp; Encryption Architecture">
        Raw document files stay strictly in browser memory for preview and local{' '}
        <span className="code-chip">SHA-256</span> commitment generation. They are never uploaded
        to an unencrypted endpoint. Confidential fields are accepted only when MongoDB CSFLE + KMS
        are configured; otherwise <span className="code-chip">POST /api/v1/documents</span>{' '}
        persists non-PII metadata and cryptographic commitments only.
      </AlertBanner>

      {confirmedRecord ? (
        <div className="card confirmation-card">
          <div className="confirmation-header">
            <div className="confirmation-icon">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <h2 className="confirmation-title">
                {confirmedRecord.source === 'backend_api'
                  ? 'Document Persisted to Vault'
                  : 'Document Staged in Offline Demo Preview'}
              </h2>
              <p className="confirmation-subtitle">{confirmedRecord.verificationResult}</p>
            </div>
          </div>

          <div className="confirmation-grid">
            <div className="sub-metric-box">
              <div className="stat-label">Reference ID</div>
              <div className="sub-metric-value">
                <span className="code-chip">{confirmedRecord.referenceId}</span>
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Credential Category</div>
              <div className="sub-metric-value">
                {getCredentialCategoryLabel(confirmedRecord.credentialCategory)}
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Document Type</div>
              <div className="sub-metric-value">
                {getDocumentTypeLabel(confirmedRecord.documentType)}
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Issuing Authority</div>
              <div className="sub-metric-value">{confirmedRecord.issuerName}</div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Selected File</div>
              <div className="sub-metric-value">
                {confirmedRecord.fileName} ({formatFileSize(confirmedRecord.fileSizeBytes)})
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">CSFLE Protection</div>
              <div className="sub-metric-value">
                <StatusBadge
                  tone={confirmedRecord.csfleEnabled ? 'ok' : 'prepared'}
                  label={
                    confirmedRecord.csfleEnabled
                      ? `Encrypted (${confirmedRecord.encryptedFieldNames?.length ?? 0} fields)`
                      : 'Non-PII Commitment Only'
                  }
                />
              </div>
            </div>
          </div>

          {confirmedRecord.sha256Commitment && (
            <div style={{ fontSize: 13, color: '#334155', wordBreak: 'break-all' }}>
              <strong>SHA-256 Commitment:</strong>{' '}
              <span className="code-chip">{confirmedRecord.sha256Commitment}</span>
              {confirmedRecord.merkleLeafHash && (
                <>
                  {' '}
                  • <strong>Merkle Leaf:</strong>{' '}
                  <span className="code-chip">{confirmedRecord.merkleLeafHash}</span>
                </>
              )}
            </div>
          )}

          <div className="confirmation-actions">
            <Link to="/verification-status" className="btn btn-primary">
              <span>View Verification Status</span>
              <ArrowRight size={16} />
            </Link>
            <Link to="/verification" className="btn btn-secondary">
              <ShieldCheck size={16} />
              <span>Generate ZKP Proof</span>
            </Link>
            <button type="button" className="btn btn-secondary" onClick={handleStartAnother}>
              <FileUp size={16} />
              <span>Submit Another Document</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="submission-grid">
          <form onSubmit={handleSubmit} noValidate className="card form-stack">
            <div className="card-header" style={{ marginBottom: 4 }}>
              <h2 className="card-title">
                <UploadCloud size={18} color="#155eef" />
                <span>Credential File &amp; Metadata</span>
              </h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Max 10 MB • PDF, PNG, JPG, WEBP
              </span>
            </div>

            {submitError && (
              <AlertBanner variant="error" title="Submission Failed">
                {submitError}
              </AlertBanner>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              onChange={handleFileInputChange}
              className="sr-only-input"
              aria-label="Choose credential document file"
            />

            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenFilePicker}
              onKeyDown={handleDropzoneKeyDown}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`dropzone ${isDragging ? 'dropzone-active' : ''} ${
                errors.file ? 'dropzone-error' : ''
              } ${selectedFile ? 'dropzone-selected' : ''}`}
              aria-label="Drag and drop document upload area"
            >
              <div className="dropzone-icon-wrap">
                <UploadCloud size={26} />
              </div>
              {selectedFile ? (
                <div className="dropzone-copy">
                  <div className="dropzone-title">File ready for local preprocessing</div>
                  <div className="dropzone-subtitle">
                    Drop a new file here or use Replace below.
                  </div>
                </div>
              ) : (
                <div className="dropzone-copy">
                  <div className="dropzone-title">
                    {isDragging ? 'Drop your document here' : 'Drag & drop your document here'}
                  </div>
                  <div className="dropzone-subtitle">
                    Supported formats: PDF, PNG, JPG, WEBP up to 10 MB
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenFilePicker();
                }}
              >
                <FileUp size={15} />
                <span>{selectedFile ? 'Choose Different File' : 'Select File'}</span>
              </button>
            </div>

            {errors.file && (
              <AlertBanner variant="error" title="File Validation Failed">
                {errors.file}
              </AlertBanner>
            )}

            {selectedFile && (
              <div className="selected-file-bar">
                <div className="selected-file-info">
                  <div className="selected-file-icon">
                    {isImageFile ? <FileImage size={20} /> : <FileText size={20} />}
                  </div>
                  <div className="selected-file-meta">
                    <div className="selected-file-name">{selectedFile.name}</div>
                    <div className="selected-file-details">
                      {formatFileSize(selectedFile.size)} • {selectedFile.type || 'Document file'}
                    </div>
                  </div>
                </div>
                <div className="selected-file-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleOpenFilePicker}
                  >
                    <RefreshCw size={14} />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={handleRemoveFile}
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}

            {fileSha256 && (
              <div style={{ fontSize: 12, color: '#475569', wordBreak: 'break-all' }}>
                <strong>Local SHA-256 Digest:</strong>{' '}
                <span className="code-chip">{fileSha256}</span>
              </div>
            )}

            <div className="grid-2">
              <div className="form-field">
                <label htmlFor="doc-category" className="form-label">
                  Document Category
                </label>
                <select
                  id="doc-category"
                  className="form-input"
                  value={credentialCategory}
                  onChange={(e) => setCredentialCategory(e.target.value as CredentialCategory)}
                >
                  {CREDENTIAL_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="form-helper-text">
                  {
                    CREDENTIAL_CATEGORY_OPTIONS.find((item) => item.value === credentialCategory)
                      ?.description
                  }
                </p>
              </div>

              <div className="form-field">
                <label htmlFor="doc-type" className="form-label">
                  Document Type
                </label>
                <select
                  id="doc-type"
                  className="form-input"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                >
                  {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="form-helper-text">
                  {DOCUMENT_TYPE_OPTIONS.find((item) => item.value === documentType)?.hint}
                </p>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="doc-issuer" className="form-label">
                Issuing Authority / Organization
              </label>
              <input
                id="doc-issuer"
                type="text"
                maxLength={160}
                className={`form-input ${errors.issuerName ? 'form-input-error' : ''}`}
                placeholder="e.g., National Accreditation Board or University Registrar"
                value={issuerName}
                onChange={(e) => {
                  setIssuerName(e.target.value);
                  if (errors.issuerName) {
                    setErrors((prev) => ({ ...prev, issuerName: undefined }));
                  }
                }}
              />
              {errors.issuerName && <p className="form-error-text">{errors.issuerName}</p>}
            </div>

            <div className="form-field">
              <div className="form-label-row">
                <label htmlFor="doc-description" className="form-label">
                  Document Description (Non-PII Metadata)
                </label>
                <span className="char-counter">{description.length}/500</span>
              </div>
              <textarea
                id="doc-description"
                rows={3}
                maxLength={500}
                className={`form-input form-textarea ${
                  errors.description ? 'form-input-error' : ''
                }`}
                placeholder="Describe the verification purpose without entering sensitive ID numbers, birth dates, or personal addresses."
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) {
                    setErrors((prev) => ({ ...prev, description: undefined }));
                  }
                }}
              />
              {errors.description && <p className="form-error-text">{errors.description}</p>}
            </div>

            {!isDemoMode && (
              <>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={anchorInMerkleLedger}
                    onChange={(e) => setAnchorInMerkleLedger(e.target.checked)}
                  />
                  <span>
                    Anchor local <span className="code-chip">SHA-256</span> commitment in the
                    tamper-evident Merkle Tree ledger (<span className="code-chip">/integrity</span>
                    ).
                  </span>
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={includeCsfleFields}
                    onChange={(e) => setIncludeCsfleFields(e.target.checked)}
                  />
                  <span>
                    Include confidential fields for MongoDB CSFLE encryption (requires active{' '}
                    <span className="code-chip">AWS KMS</span> or{' '}
                    <span className="code-chip">HashiCorp Vault</span> configuration; backend
                    rejects with <span className="code-chip">503 KMS_NOT_CONFIGURED</span> if
                    unconfigured).
                  </span>
                </label>

                {includeCsfleFields && (
                  <div className="auth-demo-box">
                    <div className="grid-3">
                      <div className="form-field">
                        <label htmlFor="csfle-name" className="form-label">
                          Subject Full Name
                        </label>
                        <input
                          id="csfle-name"
                          type="text"
                          className="form-input"
                          placeholder="Encrypted via Random AEAD"
                          value={subjectName}
                          onChange={(e) => setSubjectName(e.target.value)}
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor="csfle-docnum" className="form-label">
                          Document Number
                        </label>
                        <input
                          id="csfle-docnum"
                          type="text"
                          className="form-input"
                          placeholder="Encrypted via Deterministic AEAD"
                          value={documentNumber}
                          onChange={(e) => setDocumentNumber(e.target.value)}
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor="csfle-dob" className="form-label">
                          Date of Birth
                        </label>
                        <input
                          id="csfle-dob"
                          type="date"
                          className="form-input"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="form-field">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={privacyAcknowledged}
                  onChange={(e) => {
                    setPrivacyAcknowledged(e.target.checked);
                    if (errors.acknowledged) {
                      setErrors((prev) => ({ ...prev, acknowledged: undefined }));
                    }
                  }}
                />
                <span>
                  I confirm raw document bytes remain local in browser memory and only non-PII
                  metadata/commitments (plus optional KMS-backed CSFLE fields) are transmitted.
                </span>
              </label>
              {errors.acknowledged && <p className="form-error-text">{errors.acknowledged}</p>}
            </div>

            <div className="form-actions-end">
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                <FileCheck2 size={17} />
                <span>
                  {submitting
                    ? 'Submitting...'
                    : isDemoMode
                      ? 'Stage in Demo Preview'
                      : 'Submit Document Metadata'}
                </span>
              </button>
            </div>
          </form>

          <aside className="submission-aside">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <FileText size={18} color="#155eef" />
                  <span>Document Preview</span>
                </h2>
                {selectedFile && <StatusBadge tone="ok" label="Local Preview" />}
              </div>

              {!selectedFile && (
                <div className="preview-placeholder">
                  <FileImage size={32} color="#94a3b8" />
                  <p>
                    Select a PDF, PNG, JPG, or WEBP file to preview it locally and compute its
                    SHA-256 commitment.
                  </p>
                </div>
              )}

              {selectedFile && isImageFile && previewUrl && (
                <div className="preview-frame">
                  <img
                    src={previewUrl}
                    alt={`Local preview of ${selectedFile.name}`}
                    className="preview-image"
                  />
                </div>
              )}

              {selectedFile && isPdfFile && previewUrl && (
                <div className="preview-frame">
                  <iframe
                    src={previewUrl}
                    title={`Local PDF preview of ${selectedFile.name}`}
                    className="preview-pdf"
                  />
                </div>
              )}

              {selectedFile && !isImageFile && !isPdfFile && (
                <div className="preview-placeholder">
                  <FileText size={28} color="#155eef" />
                  <p>
                    Inline preview is not supported for this file type, but file metadata has been
                    validated.
                  </p>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <GitBranch size={18} color="#155eef" />
                  <span>Merkle Tree Integrity Check</span>
                </h2>
              </div>
              <form onSubmit={handleVerifyIntegrity} className="form-stack">
                <div className="form-field">
                  <label htmlFor="merkle-doc-id" className="form-label">
                    Document Reference ID
                  </label>
                  <input
                    id="merkle-doc-id"
                    type="text"
                    className="form-input"
                    placeholder="e.g. DOC-..."
                    value={verifyDocId}
                    onChange={(e) => setVerifyDocId(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="merkle-hash" className="form-label">
                    Candidate SHA-256 Hash
                  </label>
                  <input
                    id="merkle-hash"
                    type="text"
                    className="form-input"
                    placeholder="64-character hex digest"
                    value={verifyCandidateHash}
                    onChange={(e) => setVerifyCandidateHash(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-secondary btn-sm"
                  disabled={verifyingIntegrity}
                >
                  <Lock size={14} />
                  <span>{verifyingIntegrity ? 'Verifying...' : 'Verify Merkle Integrity'}</span>
                </button>
              </form>

              {integrityError && (
                <div style={{ marginTop: 12 }}>
                  <AlertBanner variant="error">{integrityError}</AlertBanner>
                </div>
              )}

              {integrityResult && (
                <div style={{ marginTop: 12 }}>
                  <AlertBanner
                    variant={integrityResult.intact ? 'success' : 'error'}
                    title={
                      integrityResult.intact
                        ? 'Document Intact (Merkle Proof Valid)'
                        : 'Tampering Detected!'
                    }
                  >
                    Tree v{integrityResult.treeVersion} • Leaf #{integrityResult.leafIndex} •
                    Hash Match: <span className="code-chip">{String(integrityResult.hashMatchesStored)}</span>
                  </AlertBanner>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
