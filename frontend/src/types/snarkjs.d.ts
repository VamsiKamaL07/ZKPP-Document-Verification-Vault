declare module 'snarkjs' {
  export interface Groth16Proof {
    pi_a: string[];
    pi_b: string[][];
    pi_c: string[];
    protocol: string;
    curve: string;
  }

  export type PublicSignals = string[];

  export interface FastFileMemoryDescriptor {
    type: 'mem';
    data: Uint8Array;
  }

  export interface ProverOptions {
    singleThread?: boolean;
  }

  export const groth16: {
    fullProve(
      input: Record<string, number | string>,
      wasmFile: string | Uint8Array | FastFileMemoryDescriptor,
      zkeyFile: string | Uint8Array | FastFileMemoryDescriptor,
      logger?: unknown,
      wtnsCalcOptions?: Record<string, unknown>,
      proverOptions?: ProverOptions
    ): Promise<{ proof: Groth16Proof; publicSignals: PublicSignals }>;
    verify(
      verificationKey: Record<string, unknown>,
      publicSignals: PublicSignals,
      proof: Groth16Proof
    ): Promise<boolean>;
  };
}
