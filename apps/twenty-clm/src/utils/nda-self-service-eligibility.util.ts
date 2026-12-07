export type EligibilityInput = {
  contractType: string | null;
  status: string | null;
  valueMajor: number | null;
  hasActiveTemplate: boolean;
  maxValueMajor: number;
};

export type Eligibility =
  { eligible: true } | { eligible: false; reason: string };

/** The rules legal sets for an NDA to go through without an attorney: new request, NDA, under the cap, with a house template. */
export const ndaSelfServiceEligibility = (
  input: EligibilityInput,
): Eligibility => {
  if (input.contractType !== 'NDA')
    return {
      eligible: false,
      reason: `not an NDA (${input.contractType ?? 'no type'})`,
    };
  if (input.status !== 'REQUESTED')
    return {
      eligible: false,
      reason: `status is ${input.status ?? 'unknown'}, not Requested`,
    };
  if ((input.valueMajor ?? 0) > input.maxValueMajor)
    return {
      eligible: false,
      reason: `value ${input.valueMajor} is over the self-service cap of ${input.maxValueMajor}`,
    };
  if (!input.hasActiveTemplate)
    return { eligible: false, reason: 'no active NDA template' };
  return { eligible: true };
};
