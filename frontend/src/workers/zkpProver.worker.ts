import * as snarkjs from 'snarkjs';
import type { Groth16Proof, PublicSignals } from 'snarkjs';

export type SupportedCircuitId = 'age_eligibility' | 'numeric_threshold';

export type ProvingExecutionMode = 'auto' | 'multi-worker' | 'single-thread';

export interface ZkpWorkerRequest {
  requestId: string;
  circuitId: SupportedCircuitId;
  inputs: Record<string, number | string>;
  provingMode?: ProvingExecutionMode;
}

export type ZkpWorkerProgressStage =
  | 'loading_artifacts'
  | 'computing_witness_and_proof'
  | 'completed';

export interface ZkpPerformanceMetrics {
  durationMs: number;
  artifactFetchMs: number;
  provingMs: number;
  cacheHit: boolean;
  threadingMode: 'nested-web-workers' | 'single-thread-worker';
  hardwareConcurrency: number;
  crossOriginIsolated: boolean;
  sharedArrayBufferAvailable: boolean;
}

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
      metrics: ZkpPerformanceMetrics;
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

// Persistent in-worker artifact cache so repeated proofs avoid redundant network fetches
const artifactBufferCache = new Map<
  SupportedCircuitId,
  { wasmBytes: Uint8Array; zkeyBytes: Uint8Array }
>();

function postMessageToHost(payload: ZkpWorkerResponse): void {
  self.postMessage(payload);
}

async function fetchBinaryArtifact(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ZKP artifact "${url}" (HTTP ${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function loadCircuitArtifacts(circuitId: SupportedCircuitId): Promise<{
  wasmBytes: Uint8Array;
  zkeyBytes: Uint8Array;
  cacheHit: boolean;
  fetchMs: number;
}> {
  const cached = artifactBufferCache.get(circuitId);
  if (cached) {
    return {
      wasmBytes: cached.wasmBytes,
      zkeyBytes: cached.zkeyBytes,
      cacheHit: true,
      fetchMs: 0
    };
  }

  const paths = CIRCUIT_ARTIFACT_PATHS[circuitId];
  if (!paths) {
    throw new Error(`Unsupported circuit: ${String(circuitId)}`);
  }

  const fetchStart = performance.now();
  const [wasmBytes, zkeyBytes] = await Promise.all([
    fetchBinaryArtifact(paths.wasm),
    fetchBinaryArtifact(paths.zkey)
  ]);
  const fetchMs = Math.round(performance.now() - fetchStart);

  artifactBufferCache.set(circuitId, { wasmBytes, zkeyBytes });
  return { wasmBytes, zkeyBytes, cacheHit: false, fetchMs };
}

self.onmessage = async (event: MessageEvent<ZkpWorkerRequest>) => {
  const { requestId, circuitId, inputs, provingMode = 'auto' } = event.data;
  const startedAt = performance.now();

  try {
    const nestedWorkerSupported = typeof globalThis.Worker === 'function';
    const hardwareConcurrency =
      typeof navigator === 'object' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 1;
    const crossOriginIsolated = Boolean(
      (globalThis as typeof globalThis & { crossOriginIsolated?: boolean }).crossOriginIsolated
    );
    const sharedArrayBufferAvailable = typeof SharedArrayBuffer !== 'undefined';

    const wantSingleThread =
      provingMode === 'single-thread' ||
      (provingMode === 'auto' && !nestedWorkerSupported) ||
      (provingMode === 'multi-worker' && !nestedWorkerSupported);

    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'loading_artifacts',
      message: artifactBufferCache.has(circuitId)
        ? `Using cached ${circuitId} WASM & Groth16 proving key...`
        : `Fetching ${circuitId} WASM and Groth16 proving key into worker cache...`
    });

    const { wasmBytes, zkeyBytes, cacheHit, fetchMs } = await loadCircuitArtifacts(circuitId);

    let effectiveSingleThread = wantSingleThread;

    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'computing_witness_and_proof',
      message: effectiveSingleThread
        ? 'Computing witness & Groth16 proof in single-thread worker mode...'
        : `Computing witness & Groth16 proof with ffjavascript worker pool (${hardwareConcurrency} logical cores)...`
    });

    const proveStart = performance.now();
    let result: { proof: Groth16Proof; publicSignals: PublicSignals };

    // Pass cached memory buffers; fall back to singleThread if nested Workers fail
    const runProve = (singleThreadFlag: boolean) =>
      snarkjs.groth16.fullProve(
        inputs,
        { type: 'mem', data: wasmBytes.slice() },
        { type: 'mem', data: zkeyBytes.slice() },
        undefined,
        undefined,
        { singleThread: singleThreadFlag }
      );

    try {
      result = await runProve(effectiveSingleThread);
    } catch (firstErr) {
      if (!effectiveSingleThread) {
        effectiveSingleThread = true;
        postMessageToHost({
          type: 'progress',
          requestId,
          stage: 'computing_witness_and_proof',
          message:
            'Nested Web Workers unavailable in this browser context; retrying in single-thread worker mode...'
        });
        result = await runProve(true);
      } else {
        throw firstErr;
      }
    }

    const provingMs = Math.round(performance.now() - proveStart);
    const durationMs = Math.round(performance.now() - startedAt);
    const threadingMode = effectiveSingleThread
      ? 'single-thread-worker'
      : 'nested-web-workers';

    postMessageToHost({
      type: 'progress',
      requestId,
      stage: 'completed',
      message: `Proof generated in ${durationMs} ms (${threadingMode}, ${cacheHit ? 'warm cache' : 'cold fetch'})`
    });

    postMessageToHost({
      type: 'success',
      requestId,
      circuitId,
      proof: result.proof,
      publicSignals: result.publicSignals,
      durationMs,
      metrics: {
        durationMs,
        artifactFetchMs: fetchMs,
        provingMs,
        cacheHit,
        threadingMode,
        hardwareConcurrency,
        crossOriginIsolated,
        sharedArrayBufferAvailable
      }
    });
  } catch (error) {
    postMessageToHost({
      type: 'error',
      requestId,
      message: error instanceof Error ? error.message : 'Zero-knowledge proof generation failed'
    });
  }
};
