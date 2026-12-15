# Frontend API Integration & Missing Endpoints Handoff

This document records the exact backend API contracts connected by the Phase 2 UI (`frontend/src/services/apiClient.ts`) and the endpoints still awaiting backend implementation.

## 1. Currently Connected Backend Endpoints

| Method | Path | Frontend Caller | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | `fetchBackendHealth` | Drives API/MongoDB/KMS readiness telemetry on Dashboard, Landing, and Admin pages |
| `GET` | `/api/v1/auth/status` | `fetchAuthArchitectureStatus` | Displays live backend auth readiness (`scaffolded_not_active`) on Login and Profile pages |
| `GET` | `/api/v1/documents/csfle-status` | `fetchDocumentCsfleStatus` | Displays live KMS/CSFLE schema readiness on the Document Submission page |
| `GET` | `/api/v1/verifications/status` | `fetchVerificationReadinessStatus` | Available in `apiClient.ts` for ZKP readiness checks |

## 2. Endpoints Pending Backend Implementation

Until the endpoints below are implemented, the frontend separates temporary demo data (`frontend/src/services/demoData.ts`) from production API calls and never fakes successful backend authentication or encrypted document uploads.

| Method | Path | Expected Request / Purpose | Current Backend State |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | `{ displayName, email, password, role, organizationId? }` -> `{ user, accessToken }` | Not yet added to `backend/src/routes/authRoutes.ts` (`404`) |
| `POST` | `/api/v1/auth/login` | `{ email, password }` -> `{ user, accessToken }` | Not yet added to `backend/src/routes/authRoutes.ts` (`404`) |
| `GET` | `/api/v1/auth/me` | `Authorization: Bearer <token>` -> `{ user }` | Route exists; `authenticate` returns `401` / `501` until JWT verification is added |
| `GET` | `/api/v1/documents` | Authenticated holder query -> summary counts and non-PII `DocumentMetadata` list | Not yet added to `backend/src/routes/documentRoutes.ts` (`404`) |
| `POST` | `/api/v1/documents` | Authenticated holder + CSFLE encrypted payload & non-PII commitments | Route exists with Zod validation; returns `401` / `501` placeholder |
| `GET` | `/api/v1/verifications/requests` | Authenticated query -> verification status list (`Pending`, `Verified`, `Rejected`, `Expired`), results, and rejection reasons | Not yet added to `backend/src/routes/verificationRoutes.ts` (`404`) |
