pragma circom 2.1.6;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/poseidon.circom";

/**
 * NumericThreshold
 *
 * Proves that a private numeric credential value (e.g., accreditation tier,
 * certification score, or eligibility metric) lies within
 * [requiredThreshold, maxAllowedValue] without revealing the value itself.
 */
template NumericThreshold() {
    // Private inputs
    signal input credentialValue;
    signal input credentialSalt;

    // Public inputs
    signal input requiredThreshold;
    signal input maxAllowedValue;

    // Public outputs
    signal output meetsThreshold;
    signal output credentialCommitment;

    // Enforce 32-bit unsigned integer bounds
    component valBits = Num2Bits(32);
    valBits.in <== credentialValue;

    component thresholdBits = Num2Bits(32);
    thresholdBits.in <== requiredThreshold;

    component maxBits = Num2Bits(32);
    maxBits.in <== maxAllowedValue;

    component geqThreshold = GreaterEqThan(32);
    geqThreshold.in[0] <== credentialValue;
    geqThreshold.in[1] <== requiredThreshold;

    component leqMax = LessEqThan(32);
    leqMax.in[0] <== credentialValue;
    leqMax.in[1] <== maxAllowedValue;

    meetsThreshold <== geqThreshold.out * leqMax.out;

    component poseidon = Poseidon(2);
    poseidon.inputs[0] <== credentialValue;
    poseidon.inputs[1] <== credentialSalt;
    credentialCommitment <== poseidon.out;
}

component main { public [requiredThreshold, maxAllowedValue] } = NumericThreshold();
