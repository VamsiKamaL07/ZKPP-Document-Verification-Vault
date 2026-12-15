pragma circom 2.1.6;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/poseidon.circom";

/**
 * AgeEligibility
 *
 * Proves that a holder's private date of birth satisfies a minimum age
 * requirement relative to a public reference date without revealing the
 * date of birth or salt.
 *
 * IMPORTANT SECURITY NOTE:
 * Satisfying this circuit proves knowledge of a (DOB, salt) pair matching
 * `credentialCommitment` that meets `minAge`. Real-world identity assurance
 * requires an issuer-signed/attested `credentialCommitment`.
 */
template AgeEligibility() {
    // Private inputs (never leave the client browser)
    signal input birthYear;
    signal input birthMonth;
    signal input birthDay;
    signal input credentialSalt;

    // Public inputs
    signal input currentYear;
    signal input currentMonth;
    signal input currentDay;
    signal input minAge;

    // Public outputs
    signal output isEligible;
    signal output credentialCommitment;

    // Enforce bounded bit widths to prevent prime-field wraparound attacks
    component birthYearBits = Num2Bits(12);
    birthYearBits.in <== birthYear;

    component birthMonthBits = Num2Bits(4);
    birthMonthBits.in <== birthMonth;

    component birthDayBits = Num2Bits(5);
    birthDayBits.in <== birthDay;

    component currentYearBits = Num2Bits(12);
    currentYearBits.in <== currentYear;

    component currentMonthBits = Num2Bits(4);
    currentMonthBits.in <== currentMonth;

    component currentDayBits = Num2Bits(5);
    currentDayBits.in <== currentDay;

    component minAgeBits = Num2Bits(8);
    minAgeBits.in <== minAge;

    // Enforce calendar bounds on private DOB: 1 <= month <= 12, 1 <= day <= 31, year >= 1900
    component birthYearMin = GreaterEqThan(12);
    birthYearMin.in[0] <== birthYear;
    birthYearMin.in[1] <== 1900;
    birthYearMin.out === 1;

    component birthMonthMin = GreaterEqThan(4);
    birthMonthMin.in[0] <== birthMonth;
    birthMonthMin.in[1] <== 1;
    birthMonthMin.out === 1;

    component birthMonthMax = LessEqThan(4);
    birthMonthMax.in[0] <== birthMonth;
    birthMonthMax.in[1] <== 12;
    birthMonthMax.out === 1;

    component birthDayMin = GreaterEqThan(5);
    birthDayMin.in[0] <== birthDay;
    birthDayMin.in[1] <== 1;
    birthDayMin.out === 1;

    component birthDayMax = LessEqThan(5);
    birthDayMax.in[0] <== birthDay;
    birthDayMax.in[1] <== 31;
    birthDayMax.out === 1;

    // Pack YYYYMMDD integers (max ~23,551,231 < 2^26)
    signal birthPacked;
    birthPacked <== birthYear * 10000 + birthMonth * 100 + birthDay;

    signal currentPacked;
    currentPacked <== currentYear * 10000 + currentMonth * 100 + currentDay;

    signal requiredCutoffPacked;
    requiredCutoffPacked <== birthPacked + minAge * 10000;

    component ageCheck = GreaterEqThan(26);
    ageCheck.in[0] <== currentPacked;
    ageCheck.in[1] <== requiredCutoffPacked;
    isEligible <== ageCheck.out;

    // Bind private DOB to a Poseidon commitment
    component poseidon = Poseidon(4);
    poseidon.inputs[0] <== birthYear;
    poseidon.inputs[1] <== birthMonth;
    poseidon.inputs[2] <== birthDay;
    poseidon.inputs[3] <== credentialSalt;
    credentialCommitment <== poseidon.out;
}

component main { public [currentYear, currentMonth, currentDay, minAge] } = AgeEligibility();
