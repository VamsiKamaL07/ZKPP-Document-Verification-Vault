import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import {
  ApiClientError,
  fetchVerificationReadinessStatus,
  verifyZkpProofWithBackend
} from '../services/apiClient';
import {
  GeneratedZkpBundle,
  generateProofInWorker,
  generateRandomFieldSalt
} from '../services/zkpClient';
import { ZkpReadinessStatusData, ZkpVerifyResponseData } from '../types/api';
import type { ProvingExecutionMode, SupportedCircuitId } from '../workers/zkpProver.worker';

export const VerificationPage: React.FC = () => {
  const { accessToken } = useVault();

  const [circuitId, setCircuitId] = useState<SupportedCircuitId>('age_eligibility');
  const [provingMode, setProvingMode] = useState<ProvingExecutionMode>('auto');
  const [zkpStatus, setZkpStatus] = useState<ZkpReadinessStatusData | null>(null);

  // Private inputs — kept strictly in client memory / Web Worker and NEVER sent to backend
  const [birthDate, setBirthDate] = useState('2000-05-15');
  const [minAge, setMinAge] = useState('18');
  const [credentialValue, setCredentialValue] = useState('85');
  const [requiredThreshold, setRequiredThreshold] = useState('70');
  const [maxAllowedValue, setMaxAllowedValue] = useState('100');

  // Optional non-PII credential registry identifier for revocation check
  const [credentialId, setCredentialId] = useState('');

  // Proof generation & backend verification state
  const [proving, setProving] = useState(false);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [proverError, setProverError] = useState<string | null>(null);
  const [generatedBundle, setGeneratedBundle] = useState<GeneratedZkpBundle | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<ZkpVerifyResponseData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchVerificationReadinessStatus(controller.signal)
      .then((data) => setZkpStatus(data))
      .catch(() => setZkpStatus(null));
    return () => controller.abort();
  }, []);

  const handleGenerateProof = async (event: React.FormEvent) => {
    event.preventDefault();
    setProverError(null);
    setVerifyError(null);
    setVerifyResult(null);
    setGeneratedBundle(null);
    setProving(true);

    try {
      const salt = generateRandomFieldSalt();
      let inputs: Record<string, number | string>;

      if (circuitId === 'age_eligibility') {
        const parts = birthDate.split('-').map((p) => Number(p));
        if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) {
          throw new Error('Please enter a valid Date of Birth (YYYY-MM-DD).');
        }
        const [birthYear, birthMonth, birthDay] = parts;
        const parsedMinAge = Number(minAge);
        if (!Number.isInteger(parsedMinAge) || parsedMinAge < 0 || parsedMinAge > 150) {
          throw new Error('Minimum age must be an integer between 0 and 150.');
        }

        const now = new Date();
        inputs = {
          birthYear,
          birthMonth,
          birthDay,
          credentialSalt: salt,
          currentYear: now.getFullYear(),
          currentMonth: now.getMonth() + 1,
          currentDay: now.getDate(),
          minAge: parsedMinAge
        };
      } else {
        const parsedValue = Number(credentialValue);
        const parsedThreshold = Number(requiredThreshold);
        const parsedMax = Number(maxAllowedValue);

        if (
          !Number.isInteger(parsedValue) ||
          !Number.isInteger(parsedThreshold) ||
          !Number.isInteger(parsedMax) ||
          parsedValue < 0 ||
          parsedThreshold < 0 ||
          parsedMax < parsedThreshold
        ) {
          throw new Error('Numeric values must be non-negative integers with max >= threshold.');
        }

        inputs = {
          credentialValue: parsedValue,
          credentialSalt: salt,
          requiredThreshold: parsedThreshold,
          maxAllowedValue: parsedMax
        };
      }

      const bundle = await generateProofInWorker(
        circuitId,
        inputs,
        (_stage, message) => {
          setProgressMessage(message);
        },
        provingMode
      );
      setGeneratedBundle(bundle);
    } catch (err) {
      setProverError(err instanceof Error ? err.message : 'Proof generation failed');
    } finally {
      setProving(false);
    }
  };

  const handleVerifyOnBackend = async () => {
    if (!generatedBundle) {
      return;
    }

    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);

    try {
      const result = await verifyZkpProofWithBackend(
        {
          circuitId: generatedBundle.circuitId,
          proof: generatedBundle.proof,
          publicSignals: generatedBundle.publicSignals,
          credentialId: credentialId.trim() || undefined,
          expectedMinAge:
            generatedBundle.circuitId === 'age_eligibility' ? Number(minAge) : undefined,
          expectedRequiredThreshold:
            generatedBundle.circuitId === 'numeric_threshold'
              ? Number(requiredThreshold)
              : undefined
        },
        accessToken ?? undefined
      );
      setVerifyResult(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setVerifyError(`${err.code}: ${err.message}`);
      } else {
        setVerifyError(err instanceof Error ? err.message : 'Backend verification failed');
      }
    } finally {
      setVerifying(false);
    }
  };

  const circuitReady = zkpStatus?.status === 'active_groth16';

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Zero-Knowledge Credential Verification</h1>
          <p className="page-description">
            Generate Groth16 proofs in a browser Web Worker and verify them cryptographically without
            transmitting sensitive personal inputs.
          </p>
        </div>
        <StatusBadge
          tone={circuitReady ? 'ok' : 'prepared'}
          label={circuitReady ? 'Groth16 Verifier Active' : 'Checking ZKP Backend...'}
        />
      </div>

      <AlertBanner variant="info" title="Client-Side Privacy & Trust Model">
        Private inputs (date of birth, secret credential value, random salt) remain inside your
        browser Web Worker and are never logged or sent in API requests. Note: proving an age
        threshold satisfies the circuit math for a commitment; real-world identity assurance requires
        an issuer-attested credential commitment.
      </AlertBanner>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Cpu size={18} color="#155eef" />
              <span>1. Browser Proof Generator (Web Worker)</span>
            </h2>
            <StatusBadge tone="ok" label="Non-Blocking UI" />
          </div>

          <form className="form-stack" onSubmit={handleGenerateProof}>
            <div className="form-field">
              <label className="form-label" htmlFor="zkp-circuit-select">
                Verification Circuit
              </label>
              <select
                id="zkp-circuit-select"
                className="form-input"
                value={circuitId}
                onChange={(e) => {
                  setCircuitId(e.target.value as SupportedCircuitId);
                  setGeneratedBundle(null);
                  setVerifyResult(null);
                  setProverError(null);
                  setProgressMessage(null);
                }}
              >
                <option value="age_eligibility">
                  Age Eligibility (age_eligibility.circom)
                </option>
                <option value="numeric_threshold">
                  Numeric Credential Threshold (numeric_threshold.circom)
                </option>
              </select>
            </div>

            {circuitId === 'age_eligibility' ? (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor="zkp-dob-input">
                    Date of Birth (Private Input — Stays on Client)
                  </label>
                  <input
                    id="zkp-dob-input"
                    type="date"
                    className="form-input"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    required
                  />
                  <span className="form-helper-text">
                    Blinded with a fresh browser CSPRNG salt into a Poseidon commitment.
                  </span>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="zkp-min-age">
                    Required Minimum Age (Public Input)
                  </label>
                  <input
                    id="zkp-min-age"
                    type="number"
                    min={0}
                    max={150}
                    className="form-input"
                    value={minAge}
                    onChange={(e) => setMinAge(e.target.value)}
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor="zkp-cred-val">
                    Numeric Credential Value (Private Input — Stays on Client)
                  </label>
                  <input
                    id="zkp-cred-val"
                    type="number"
                    min={0}
                    className="form-input"
                    value={credentialValue}
                    onChange={(e) => setCredentialValue(e.target.value)}
                    required
                  />
                </div>

                <div className="grid-2">
                  <div className="form-field">
                    <label className="form-label" htmlFor="zkp-threshold">
                      Required Threshold (Public)
                    </label>
                    <input
                      id="zkp-threshold"
                      type="number"
                      min={0}
                      className="form-input"
                      value={requiredThreshold}
                      onChange={(e) => setRequiredThreshold(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="zkp-max-val">
                      Max Allowed Value (Public)
                    </label>
                    <input
                      id="zkp-max-val"
                      type="number"
                      min={0}
                      className="form-input"
                      value={maxAllowedValue}
                      onChange={(e) => setMaxAllowedValue(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="zkp-proving-mode">
                WebAssembly Worker Mode
              </label>
              <select
                id="zkp-proving-mode"
                className="form-input"
                value={provingMode}
                onChange={(e) => setProvingMode(e.target.value as ProvingExecutionMode)}
              >
                <option value="auto">Auto (Persistent Worker + Multi-Worker Pool + Cache)</option>
                <option value="single-thread">Single-Thread Worker (Baseline Comparison)</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="zkp-cred-id">
                Optional Registry Credential ID (for Revocation Check)
              </label>
              <input
                id="zkp-cred-id"
                type="text"
                className="form-input"
                placeholder="e.g. CRED-2026-001"
                value={credentialId}
                onChange={(e) => setCredentialId(e.target.value)}
              />
            </div>

            {progressMessage && (
              <div className="notice-banner" role="status">
                <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{progressMessage}</span>
              </div>
            )}

            {proverError && (
              <AlertBanner variant="error" title="Proof Generation Error">
                {proverError}
              </AlertBanner>
            )}

            <div className="form-actions-end">
              <button type="submit" className="btn btn-primary" disabled={proving}>
                <ShieldCheck size={16} />
                <span>{proving ? 'Generating Proof...' : 'Generate Zero-Knowledge Proof'}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <UserCheck size={18} color="#155eef" />
              <span>2. Backend Groth16 Verification</span>
            </h2>
            <StatusBadge
              tone={generatedBundle ? 'ok' : 'prepared'}
              label={generatedBundle ? 'Proof Ready' : 'Awaiting Proof'}
            />
          </div>

          {!generatedBundle ? (
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
              Generate a proof on the left to inspect its public signals and Groth16 proof payload.
              Only the cryptographic proof and public signals are transmitted to{' '}
              <span className="code-chip">POST /api/v1/verifications/verify</span>.
            </p>
          ) : (
            <div className="form-stack">
              <div>
                <div className="stat-label" style={{ marginBottom: 6 }}>
                  Public Signals (No Private Inputs)
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 8,
                    background: '#f8fbff',
                    border: '1px solid #d6e4f2',
                    fontSize: 12,
                    overflowX: 'auto'
                  }}
                >
                  {JSON.stringify(generatedBundle.publicSignals, null, 2)}
                </pre>
              </div>

              <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.7 }}>
                Protocol: <span className="code-chip">{generatedBundle.proof.protocol}</span> •
                Curve: <span className="code-chip">{generatedBundle.proof.curve}</span> • Total:{' '}
                <span className="code-chip">{generatedBundle.durationMs} ms</span>
                <div>
                  Threading: <span className="code-chip">{generatedBundle.metrics.threadingMode}</span>{' '}
                  • Cores: <span className="code-chip">{generatedBundle.metrics.hardwareConcurrency}</span>{' '}
                  • Cache: <span className="code-chip">{generatedBundle.metrics.cacheHit ? 'Warm Hit' : 'Cold Fetch'}</span>{' '}
                  • Proving: <span className="code-chip">{generatedBundle.metrics.provingMs} ms</span>{' '}
                  • Fetch: <span className="code-chip">{generatedBundle.metrics.artifactFetchMs} ms</span>
                </div>
              </div>

              <div className="form-actions-end">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleVerifyOnBackend()}
                  disabled={verifying}
                >
                  <Send size={16} />
                  <span>{verifying ? 'Verifying...' : 'Verify Proof on Backend'}</span>
                </button>
              </div>

              {verifyError && (
                <AlertBanner variant="error" title="Backend Verification Request Failed">
                  {verifyError}
                </AlertBanner>
              )}

              {verifyResult && (
                <AlertBanner
                  variant={verifyResult.verified ? 'success' : 'error'}
                  title={
                    verifyResult.verified
                      ? 'Cryptographic Verification Passed'
                      : 'Verification Rejected'
                  }
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {verifyResult.verified ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <ShieldAlert size={16} />
                      )}
                      <span>{verifyResult.reason}</span>
                    </div>
                    <div style={{ fontSize: 12 }}>
                      Groth16 Valid:{' '}
                      <span className="code-chip">{String(verifyResult.cryptographicallyValid)}</span>{' '}
                      • Claim Satisfied:{' '}
                      <span className="code-chip">{String(verifyResult.claimSatisfied)}</span> •
                      Revocation: <span className="code-chip">{verifyResult.revocationStatus}</span>
                    </div>
                  </div>
                </AlertBanner>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
