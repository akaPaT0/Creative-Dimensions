// Optional answers to "Why are you leaving?" when a customer deletes their account.
// The Android app sends the same ids.
export const DELETION_REASONS = [
  { id: "not-using", label: "I don’t use it anymore" },
  { id: "privacy", label: "Privacy concerns" },
  { id: "order-problem", label: "A problem with an order" },
  { id: "prices", label: "Prices or delivery costs" },
  { id: "other-account", label: "I have another account" },
  { id: "other", label: "Something else" },
] as const;

export type DeletionReasonId = (typeof DELETION_REASONS)[number]["id"];

export const DELETION_DETAILS_MAX = 500;

export function deletionReasonLabel(id: string) {
  return DELETION_REASONS.find((reason) => reason.id === id)?.label ?? "";
}
