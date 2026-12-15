import type { Groth16Proof, PublicSignals } from 'snarkjs';
import type {
  SupportedCircuitId,
  ZkpWorkerProgressStage,
  ZkpWorkerRequest,
  ZkpWorkerResponse
} from '../workers/zkpProver.worker';

export interface GeneratedZkpBundle {
  circuitId: SupportedCircuitId;
  proof: Groth16Proof;
  publicSignals: PublicSignals;
  durationMs: number;
}

export function generateRandomFieldSalt(): string {
  const bytes = new Uint32Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (part) => part.toString().padStart(10, '0')).join('');
}

export function generateProofInWorker(
  circuitId: SupportedCircuitId,
  inputs: Record<string, number | string>,
  onProgress?: (stage: ZkpWorkerProgressStage, message: string) => void
): Promise<GeneratedZkpBundle> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('../workers/zkpProver.worker.ts', import.meta.url),
      { type: 'module' }
    );
    const requestId = crypto.randomUUID();

    worker.onmessage = (event: MessageEvent<ZkpWorkerResponse>) => {
      const payload = event.data;
      if (payload.requestId !== requestId) {
        return;
      }

      if (payload.type === 'progress') {
        onProgress?.(payload.stage, payload.message);
        return;
      }

      if (payload.type === 'success') {
        worker.terminate();
        resolve({
          circuitId: payload.circuitId,
          proof: payload.proof,
          publicSignals: payload.publicSignals,
          durationMs: payload.durationMs
        });
        return;
      }

      if (payload.type === 'error') {
        worker.terminate();
        reject(new Error(payload.message));
      }
    };

    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'ZKP Web Worker encountered an unexpected error'));
    };

    const requestPayload: ZkpWorkerRequest = {
      requestId,
      circuitId,
      inputs
    };
    worker.postMessage(requestPayload);
  });
}
