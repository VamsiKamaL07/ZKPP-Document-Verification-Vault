import mongoose, { Document, Schema } from 'mongoose';

export interface IMerkleProofStep {
  position: 'left' | 'right';
  hash: string;
}

export interface IMerkleLedgerEntry extends Document {
  documentId: string;
  documentHash: string;
  leafHash: string;
  leafIndex: number;
  merkleRoot: string;
  merkleProof: IMerkleProofStep[];
  treeVersion: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMerkleSnapshot extends Document {
  treeVersion: number;
  merkleRoot: string;
  leafCount: number;
  leaves: string[];
  createdAt: Date;
}

const merkleProofStepSchema = new Schema<IMerkleProofStep>(
  {
    position: {
      type: String,
      enum: ['left', 'right'],
      required: true
    },
    hash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    }
  },
  { _id: false }
);

const merkleLedgerEntrySchema = new Schema<IMerkleLedgerEntry>(
  {
    documentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    documentHash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    },
    leafHash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/,
      index: true
    },
    leafIndex: {
      type: Number,
      required: true,
      min: 0
    },
    merkleRoot: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    },
    merkleProof: {
      type: [merkleProofStepSchema],
      default: []
    },
    treeVersion: {
      type: Number,
      required: true,
      min: 1
    },
    createdBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const merkleSnapshotSchema = new Schema<IMerkleSnapshot>(
  {
    treeVersion: {
      type: Number,
      required: true,
      unique: true,
      min: 1
    },
    merkleRoot: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    },
    leafCount: {
      type: Number,
      required: true,
      min: 1
    },
    leaves: {
      type: [String],
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

export const MerkleLedgerEntryModel = mongoose.model<IMerkleLedgerEntry>(
  'MerkleLedgerEntry',
  merkleLedgerEntrySchema
);

export const MerkleSnapshotModel = mongoose.model<IMerkleSnapshot>(
  'MerkleSnapshot',
  merkleSnapshotSchema
);
