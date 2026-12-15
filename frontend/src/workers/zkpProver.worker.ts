import * as snarkjs from 'snarkjs';
import type { Groth16Proof, PublicSignals } from 'snarkjs';

export type SupportedCircuitId = 'age_eligibility' | 'numeric_threshold';

export interface ZkpWorkerRequest {
  requestId: string;
  circuitId: SupportedCircuitId;
  inputs: Record<string, number | string>;
}

export type ZkpWorkerProgressStage =
  | 'loading_artifacts'
  | 'computing_witness_and_proof'
  | 'completed';

export type ZkpWorkerResponse =
  | {
      type: 'progress';
      requestId: string;
      stage: ZkpWorkerProgressStage;
      message: string;
    }
  | {
      type: 'success';
      requestId: string;
      circuitId: SupportedCircuitId;
      proof: Groth16Proof;
      publicSignals: PublicSignals;
      durationMs: number;
    }
  | {
      type: 'error';
      requestId: string;
      message: string;
    };

const CIRCUIT_ARTIFACT_PATHS: Record<SupportedCircuitId, { wasm: string; zkey: string }> = {
  age_eligibility: {
    wasm: '/zkp/age_eligibility.wasm',
    zkey: '/zkp/age_eligibility_final.zkey'
  },
  numeric_threshold: {
    wasm: '/zkp/numeric_threshold.wasm',
    zkey: '/zkp/numeric_threshold_final.zkey'
  }
};

function postMessageToHost(payload: ZkpWorkerResponse): void {
  self.postMessage(payload);
}

self.onmessage = async (event: MessageEvent<ZkpWorkerRequest>) => {
  const { requestId, circuitId, inputs } = event.data;
  const startedAt = performance.now();

  try {
    const artifacts = CIRCUIT_ARTIFACT_PATHS[circuitId];
    if (!artifacts) {
      throw new Error(`Unsupported circuit: ${String(circuitId)}`);
    }

    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'loading_artifacts',
      message: `Loading ${circuitId} WASM and Groth16 proving key inside Web Worker...`
    });

    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'computing_witness_and_proof',
      message: 'Computing witness and Groth16 zero-knowledge proof locally...'
    });

    // Private inputs remain strictly in browser worker memory and are never logged or sent
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
      inputs,
      artifacts.wasm,
      artifacts.zkey
    );

    const durationMs = Math.round(performance.now() - startedAt);
    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'completed',
      message: `Proof generated in ${durationMs} ms`
    });

    postMessageToHost({
      type: 'success',
      requestId,
      circuitId,
      proof,
      publicSignals,
      durationMs
    });
  } catch (error) {
    postMessageToHost({
      type: 'error',
      requestId,
      message: error instanceof Error ? error.message : 'Zero-knowledge proof generation failed'
    });
  }
};
