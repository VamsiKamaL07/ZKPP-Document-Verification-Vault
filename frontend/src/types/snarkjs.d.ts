declare module 'snarkjs' {
  export interface Groth16Proof {
    pi_a: string[];
    pi_b: string[][];
    pi_c: string[];
    protocol: string;
    curve: string;
  }

  export type PublicSignals = string[];

  export const groth16: {
    fullProve(
      input: Record<string, number | string>,
      wasmFile: string | Uint8Array,
      zkeyFile: string | Uint8Array
    ): Promise<{ proof: Groth16Proof; publicSignals: PublicSignals }>;
    verify(
      verificationKey: Record<string, unknown>,
      publicSignals: PublicSignals,
      proof: Groth16Proof
    ): Promise<boolean>;
  };
}
