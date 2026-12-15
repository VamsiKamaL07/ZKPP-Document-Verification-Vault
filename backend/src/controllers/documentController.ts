import { createHash } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { getKmsReadinessReport } from '../config/kms';
import { AppError } from '../middleware/errorHandler';
import {
  DocumentMetadataModel,
  ICsfleEncryptedFields,
  IEncryptionMetadata
} from '../models/DocumentMetadata';
import { appendAuditRecordIfDbReady } from '../services/auditService';
import {
  decryptDocumentSensitiveFields,
  encryptDocumentSensitiveFields,
  getCsflePreparationStatus
} from '../services/csfleService';
import { registerDocumentInLedger } from '../services/merkleService';

function summarizeEncryptedFields(fields?: ICsfleEncryptedFields): string[] {
  if (!fields) {
    return [];
  }
  const names: string[] = [];
  if (fields.encryptedSubjectName) names.push('encryptedSubjectName');
  if (fields.encryptedDocumentNumber) names.push('encryptedDocumentNumber');
  if (fields.encryptedDateOfBirth) names.push('encryptedDateOfBirth');
  if (fields.encryptedAttributes) names.push('encryptedAttributes');
  return names;
}

export function getDocumentVaultStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getCsflePreparationStatus()
  });
}

export async function listDocumentsMetadata(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (mongoose.connection.readyState !== 1) {
      throw new AppError(
        503,
        'DATABASE_UNAVAILABLE',
        'MongoDB connection is required to query document metadata'
      );
    }

    const filter =
      req.user?.role === 'admin'
        ? {}
        : { ownerId: req.user!.userId };

    const documents = await DocumentMetadataModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const sanitized = documents.map((doc) => {
      const { csfleEncryptedFields, ...rest } = doc;
      return {
        ...rest,
        encryptedFieldNames: summarizeEncryptedFields(csfleEncryptedFields)
      };
    });

    res.status(200).json({
      success: true,
      data: {
        total: sanitized.length,
        documents: sanitized
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function submitDocumentMetadata(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (mongoose.connection.readyState !== 1) {
      throw new AppError(
        503,
        'DATABASE_UNAVAILABLE',
        'MongoDB connection is required to persist document submissions'
      );
    }

    const {
      documentType,
      credentialCategory,
      issuerName,
      description,
      fileMetadata,
      sha256Commitment,
      zkpCommitment,
      anchorInMerkleLedger,
      sensitiveFields
    } = req.body;

    const hasSensitiveFields =
      sensitiveFields !== undefined &&
      Object.values(sensitiveFields as Record<string, unknown>).some(
        (val) =>
          (typeof val === 'string' && val.trim().length > 0) ||
          (typeof val === 'object' && val !== null && Object.keys(val).length > 0)
      );

    let csfleEncryptedFields: ICsfleEncryptedFields = {};
    let encryptionMetadata: IEncryptionMetadata = {
      csfleEnabled: false,
      kmsProvider: getKmsReadinessReport().provider,
      keyAltName: env.CSFLE_KEY_ALT_NAME,
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      schemaVersion: '1.0.0'
    };
    let encryptedFieldNames: string[] = [];

    if (hasSensitiveFields) {
      const encryptedResult = await encryptDocumentSensitiveFields(sensitiveFields);
      csfleEncryptedFields = encryptedResult.csfleEncryptedFields;
      encryptionMetadata = {
        ...encryptedResult.encryptionMetadata
      };
      encryptedFieldNames = encryptedResult.encryptedFieldNames;
    }

    const effectiveCommitment =
      typeof sha256Commitment === 'string' && /^[a-f0-9]{64}$/i.test(sha256Commitment)
        ? sha256Commitment.toLowerCase()
        : createHash('sha256')
            .update(
              `${req.user!.userId}:${documentType}:${credentialCategory}:${issuerName}:${Date.now()}`
            )
            .digest('hex');

    const created = await DocumentMetadataModel.create({
      ownerId: req.user!.userId,
      documentType,
      credentialCategory,
      issuerName,
      description,
      fileMetadata,
      status: hasSensitiveFields ? 'stored' : 'pending_encryption',
      sha256Commitment: effectiveCommitment,
      zkpCommitment,
      encryptionMetadata,
      csfleEncryptedFields
    });

    if (anchorInMerkleLedger) {
      const ledgerEntry = await registerDocumentInLedger({
        documentId: created.referenceCode,
        documentHash: effectiveCommitment,
        actorId: req.user!.userId,
        actorRole: req.user!.role
      });
      created.merkleLeafHash = ledgerEntry.leafHash;
      await created.save();
    }

    await appendAuditRecordIfDbReady({
      eventType: hasSensitiveFields ? 'DOCUMENT_CSFLE_ENCRYPTED' : 'DOCUMENT_METADATA_CREATED',
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      resourceType: 'DocumentMetadata',
      resourceId: created.referenceCode,
      metadata: {
        referenceCode: created.referenceCode,
        documentType: created.documentType,
        credentialCategory: created.credentialCategory,
        csfleEnabled: created.encryptionMetadata.csfleEnabled,
        kmsProvider: created.encryptionMetadata.kmsProvider,
        encryptedFieldCount: encryptedFieldNames.length
      }
    });

    const plain = created.toObject();
    const { csfleEncryptedFields: _omitted, ...safeDocument } = plain;

    res.status(201).json({
      success: true,
      data: {
        document: {
          ...safeDocument,
          encryptedFieldNames
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function decryptAuthorizedDocumentFields(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (mongoose.connection.readyState !== 1) {
      throw new AppError(
        503,
        'DATABASE_UNAVAILABLE',
        'MongoDB connection is required for authorized CSFLE decryption'
      );
    }

    const documentId = String(req.params.documentId);
    const query = mongoose.Types.ObjectId.isValid(documentId)
      ? { _id: documentId }
      : { referenceCode: documentId };

    const doc = await DocumentMetadataModel.findOne(query);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document record not found');
    }

    const isOwner = String(doc.ownerId) === req.user!.userId;
    const isAdmin = req.user!.role === 'admin';
    if (!isOwner && !isAdmin) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only the document owner or an authorized administrator may decrypt CSFLE fields'
      );
    }

    if (!doc.encryptionMetadata.csfleEnabled) {
      throw new AppError(
        400,
        'CSFLE_NOT_APPLIED',
        'This document does not contain CSFLE-encrypted fields'
      );
    }

    const decryptedFields = await decryptDocumentSensitiveFields(doc.csfleEncryptedFields);

    await appendAuditRecordIfDbReady({
      eventType: 'DOCUMENT_CSFLE_DECRYPTED',
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      resourceType: 'DocumentMetadata',
      resourceId: doc.referenceCode,
      metadata: {
        referenceCode: doc.referenceCode,
        decryptedFieldCount: Object.keys(decryptedFields).length
      }
    });

    res.status(200).json({
      success: true,
      data: {
        referenceCode: doc.referenceCode,
        decryptedFields
      }
    });
  } catch (error) {
    next(error);
  }
}
