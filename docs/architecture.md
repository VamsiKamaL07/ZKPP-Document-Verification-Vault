# System Architecture & Security Boundaries

## 1. High-Level Architecture

```text
[React + TS Frontend]  <-- HTTPS / CORS -->  [Express + TS API]  <-- Mongoose/CSFLE -->  [MongoDB]
                                                    |                                        |
                                                    +--> [KMS Config: AWS KMS / Vault]       |
                                                    +--> [Circom / SnarkJS Verifier]         |
                                                    +--> [SHA-256 Hash Chain & Merkle Utils] +
```

## 2. Data Privacy & CSFLE Design

- Sensitive user attributes (full name, document number, date of birth, credential attributes) are modeled inside `DocumentMetadata.csfleEncryptedFields` strictly as BSON `Buffer` fields.
- Non-sensitive queryable metadata (`documentType`, `credentialCategory`, `issuerName`, `status`, `sha256Commitment`, `zkpCommitment`) stays outside the encrypted envelope for indexing and workflow state transitions.
- See `config/csfle-schema.example.json` for the target automatic encryption schema map.

## 3. Audit Trail & Integrity

- `AuditRecord` enforces a monotonic `sequenceNumber`, `integrity.previousHash`, and `integrity.entryHash` (`SHA-256`).
- `backend/src/services/auditService.ts` provides:
  - `computeAuditEntryHash`: Canonical JSON serialization + SHA-256 digest.
  - `verifyAuditHashChain`: Verifies link continuity from `GENESIS_HASH` (`0` x 64) and detects payload tampering.
  - `computeMerkleRoot`: Balanced binary SHA-256 Merkle root computation for batch anchoring.

## 4. Zero-Knowledge Proof Boundary

- `VerificationRequest` stores claim type (`age_over_18`, `age_over_21`, `accreditation_valid`, `custom_zkp_claim`), non-PII predicate parameters, and SnarkJS proof outputs (`protocol`, `circuitId`, `proofPayload`, `publicSignals`).
- Circuits will live under `circuits/src/` with compiled artifacts excluded from git via `.gitignore`.
