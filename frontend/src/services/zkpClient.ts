import type { Groth16Proof, PublicSignals } from 'snarkjs';
import type {
  ProvingExecutionMode,
  SupportedCircuitId,
  ZkpPerformanceMetrics,
  ZkpWorkerProgressStage,
  ZkpWorkerRequest,
  ZkpWorkerResponse
} from '../workers/zkpProver.worker';

export interface GeneratedZkpBundle {
  circuitId: SupportedCircuitId;
  proof: Groth16Proof;
  publicSignals: PublicSignals;
  durationMs: number;
  metrics: ZkpPerformanceMetrics;
}

interface PendingWorkerJob {
  resolve: (bundle: GeneratedZkpBundle) => void;
  reject: (err: Error) => void;
  onProgress?: (stage: ZkpWorkerProgressStage, message: string) => void;
}

// Persistent worker singleton preserves ffjavascript's curve_bn128 tables & artifact buffers
let sharedWorker: Worker | null = null;
const pendingJobs = new Map<string, PendingWorkerJob>();

function getOrCreateWorker(): Worker {
  if (sharedWorker) {
    return sharedWorker;
  }

  const worker = new Worker(new URL('../workers/zkpProver.worker.ts', import.meta.url), {
    type: 'module'
  });

  worker.onmessage = (event: MessageEvent<ZkpWorkerResponse>) => {
    const payload = event.data;
    const job = pendingJobs.get(payload.requestId);
    if (!job) {
      return;
    }

    if (payload.type === 'progress') {
      job.onProgress?.(payload.stage, payload.message);
      return;
    }

    pendingJobs.delete(payload.requestId);

    if (payload.type === 'success') {
      job.resolve({
        circuitId: payload.circuitId,
        proof: payload.proof,
        publicSignals: payload.publicSignals,
        durationMs: payload.durationMs,
        metrics: payload.metrics
      });
      return;
    }

    if (payload.type === 'error') {
      job.reject(new Error(payload.message));
    }
  };

  worker.onerror = (err) => {
    const error = new Error(err.message || 'ZKP Web Worker encountered an unexpected error');
    for (const [, job] of pendingJobs.entries()) {
      job.reject(error);
    }
    pendingJobs.clear();
    worker.terminate();
    sharedWorker = null;
  };

  sharedWorker = worker;
  return worker;
}

export function terminateSharedZkpWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  pendingJobs.clear();
}

export function generateRandomFieldSalt(): string {
  const bytes = new Uint32Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (part) => part.toString().padStart(10, '0')).join('');
}

export function generateProofInWorker(
  circuitId: SupportedCircuitId,
  inputs: Record<string, number | string>,
  onProgress?: (stage: ZkpWorkerProgressStage, message: string) => void,
  provingMode: ProvingExecutionMode = 'auto'
): Promise<GeneratedZkpBundle> {
  return new Promise((resolve, reject) => {
    const worker = getOrCreateWorker();
    const requestId = crypto.randomUUID();

    pendingJobs.set(requestId, { resolve, reject, onProgress });

    const requestPayload: ZkpWorkerRequest = {
      requestId,
      circuitId,
      inputs,
      provingMode
    };
    worker.postMessage(requestPayload);
  });
}
