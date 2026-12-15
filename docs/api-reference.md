# REST API Reference (Phase 3 Cryptographic & Security Workflows)

Base URL: `http://localhost:4000/api/v1`

All responses use a JSON envelope:
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: ..., "requestId": "..." } }`

---

## 1. Authentication & RBAC

| Method | Path | Auth | Request Body | Response `data` |
| --- | --- | --- | --- | --- |
| `GET` | `/auth/status` | Public | — | `{ status: "active_jwt_hs256", supportedRoles, ... }` |
| `POST` | `/auth/register` | Public | `{ displayName, email, password, role, organizationId? }` | `{ user, accessToken }` |
| `POST` | `/auth/login` | Public | `{ email, password }` | `{ user, accessToken }` |
| `GET` | `/auth/me` | Bearer JWT | — | `{ user }` |

---

## 2. Zero-Knowledge Proof Verification

| Method | Path | Auth | Request Body | Response `data` |
| --- | --- | --- | --- | --- |
| `GET` | `/verifications/status` | Public | — | `{ status: "active_groth16", protocol, circuits, ... }` |
| `GET` | `/verifications/requests` | Bearer JWT | — | `{ requests: IVerificationRequest[] }` |
| `POST` | `/verifications/requests` | Optional JWT | `{ holderId, claimType, credentialId?, claimParameters?, expiresInMinutes? }` | `{ request }` |
| `POST` | `/verifications/verify` | Optional JWT | `{ circuitId, proof, publicSignals, requestCode?, credentialId?, expectedMinAge?, expectedRequiredThreshold? }` | `{ verified, cryptographicallyValid, claimSatisfied, credentialCommitment, revocationStatus, reason, publicMetadata, verifiedAt }` |

> **Privacy Enforcement:** `POST /verifications/verify` rejects any request containing private input fields (`birthYear`, `birthMonth`, `birthDay`, `dateOfBirth`, `dob`, `credentialSalt`, `credentialValue`, `documentNumber`, `subjectName`, `ssn`) with `400 PRIVACY_VIOLATION_PRIVATE_INPUTS_FORBIDDEN`.

---

## 3. Merkle Tree Document Integrity Ledger

| Method | Path | Auth | Request Body | Response `data` |
| --- | --- | --- | --- | --- |
| `GET` | `/integrity/summary` | Public | — | `{ totalDocuments, latestTreeVersion, latestMerkleRoot, updatedAt }` |
| `POST` | `/integrity/documents` | Bearer JWT | `{ documentId, documentHash }` (64-char SHA-256 hex) | `{ entry }` |
| `POST` | `/integrity/verify` | Optional JWT | `{ documentId, candidateDocumentHash }` | `{ documentId, intact, tampered, hashMatchesStored, merkleProofValid, merkleRoot, treeVersion, leafIndex }` |

---

## 4. Dynamic Credential Revocation Registry

| Method | Path | Auth | Request Body | Response `data` |
| --- | --- | --- | --- | --- |
| `POST` | `/credentials` | `admin` or `verifier` | `{ credentialId, credentialCommitment?, issuerId?, holderRef, credentialType, expiresAt }` | `{ credential }` |
| `GET` | `/credentials/:identifier/status` | Optional JWT | — (`:identifier` matches `credentialId` or `credentialCommitment`) | `{ found, credentialId, status, isValid, reason, expiresAt, revokedAt }` |
| `POST` | `/credentials/:identifier/revoke` | `admin` or `verifier` | `{ reason }` | `{ credential }` |

---

## 5. Multi-Party Authorization Workflow

All endpoints require Bearer JWT with role `admin` or `verifier`.

| Method | Path | Request Body | Response `data` |
| --- | --- | --- | --- |
| `GET` | `/approvals` | — (query: `?status=pending&limit=50`) | `{ requests }` |
| `GET` | `/approvals/:requestId` | — | `{ approvalRequest }` |
| `POST` | `/approvals` | `{ actionType, targetResourceType, targetResourceId, proposedChanges, requiredApprovals (>=2), authorizedApprovers }` | `{ approvalRequest }` |
| `POST` | `/approvals/:requestId/decisions` | `{ decision: "approved" \| "rejected", comment? }` | `{ approvalRequest }` |

Target updates (`DOCUMENT_UPDATE`, `CREDENTIAL_REVOKE`) execute **only** after `requiredApprovals` distinct authorized participants approve.

---

## 6. SHA-256 Tamper-Evident Audit Logging

| Method | Path | Auth | Response `data` |
| --- | --- | --- | --- |
| `GET` | `/audit/status` | Public | `{ status: "hash-chain-active", hashAlgorithm: "SHA-256", genesisHash, ... }` |
| `GET` | `/audit/records` | `admin` or `verifier` | `{ records, total, limit, offset }` |
| `GET` | `/audit/verify-chain` | `admin` or `verifier` | `{ valid, checkedCount, latestSequence, latestHash, brokenAtSequence? }` (`409` if tampered) |
