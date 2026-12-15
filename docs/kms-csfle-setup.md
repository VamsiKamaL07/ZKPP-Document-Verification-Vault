# MongoDB Client-Side Field-Level Encryption (CSFLE) & External KMS Setup Guide

## 1. Protected Fields & Algorithms

`DocumentMetadata.csfleEncryptedFields` restricts sensitive personal fields strictly to BSON `Buffer` (BSON Binary subtype 6) payloads produced by `mongodb-client-encryption` (`ClientEncryption`):

| Field Path | BSON Type | CSFLE Algorithm | Purpose |
| --- | --- | --- | --- |
| `csfleEncryptedFields.encryptedSubjectName` | `string` | `AEAD_AES_256_CBC_HMAC_SHA_512-Random` | Protects holder full name against plaintext DB exposure |
| `csfleEncryptedFields.encryptedDocumentNumber` | `string` | `AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic` | Allows encrypted equality matching when required |
| `csfleEncryptedFields.encryptedDateOfBirth` | `string` | `AEAD_AES_256_CBC_HMAC_SHA_512-Random` | Protects date of birth (age is proven via ZKP without exposing DOB) |
| `csfleEncryptedFields.encryptedAttributes` | `object` | `AEAD_AES_256_CBC_HMAC_SHA_512-Random` | Protects arbitrary credential attributes |

Reference schema map template: [`config/csfle-schema.example.json`](../config/csfle-schema.example.json).

---

## 2. Option A: AWS KMS Configuration

1. Create a symmetric Customer Managed Key (CMK) in AWS KMS (`SYMMETRIC_DEFAULT`).
2. Attach an IAM policy allowing `kms:Encrypt`, `kms:Decrypt`, and `kms:GenerateDataKey` on the CMK ARN for your application's IAM principal.
3. Configure `backend/.env` (never commit `.env` files):

```env
KMS_PROVIDER=aws
CSFLE_KEY_VAULT_NAMESPACE=encryption.__keyVault
CSFLE_KEY_ALT_NAME=zkpp-vault-doc-dek
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_KMS_KEY_ARN=arn:aws:kms:us-east-1:123456789012:key/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

4. Optional for Automatic CSFLE query encryption: download the MongoDB `crypt_shared` dynamic library and set:

```env
MONGODB_CRYPT_SHARED_LIB_PATH=/path/to/mongo_crypt_v1.so
```

---

## 3. Option B: HashiCorp Vault Configuration

### Vault Transit Secrets Engine
1. Enable Transit and create an encryption key:
   ```bash
   vault secrets enable transit
   vault write -f transit/keys/zkpp-vault-cmk
   ```
2. Configure `backend/.env`:
   ```env
   KMS_PROVIDER=hashicorp-vault
   CSFLE_KEY_VAULT_NAMESPACE=encryption.__keyVault
   CSFLE_KEY_ALT_NAME=zkpp-vault-doc-dek
   VAULT_ADDR=https://vault.example.com:8200
   VAULT_TOKEN=hvs....
   VAULT_TRANSIT_KEY_NAME=zkpp-vault-cmk
   VAULT_NAMESPACE=
   ```

### Vault Enterprise KMIP Secrets Engine (Native MongoDB KMIP)
If using HashiCorp Vault Enterprise with KMIP enabled, set:
```env
KMS_PROVIDER=hashicorp-vault
VAULT_KMIP_ENDPOINT=vault.example.com:5696
```

---

## 4. Verification & Fail-Closed Behavior

- Check readiness via `GET /api/v1/documents/csfle-status`.
- Submitting `sensitiveFields` to `POST /api/v1/documents` when `KMS_PROVIDER=unconfigured` fails closed with `503 KMS_NOT_CONFIGURED`—plaintext PII is never persisted and Base64 fallbacks are never used.
- Authorized decryption (`GET /api/v1/documents/:documentId/decrypt`) is restricted by backend middleware + ownership check to the document owner (`holder`) or `admin`, and every decryption event is recorded in the SHA-256 hash-chain audit log.
