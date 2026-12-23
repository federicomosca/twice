/**
 * The Item proposed for Resume when a vault is opened. Chosen once per vault
 * and app run; gone for good once dismissed or once any timer is seen.
 */
const offers = new Map<string, string | null>()

export function resumeOfferFor(
  vaultId: string,
  pick: () => string | null,
): string | null {
  if (!offers.has(vaultId)) offers.set(vaultId, pick())
  return offers.get(vaultId) ?? null
}

export function dropResumeOffer(vaultId: string): void {
  offers.set(vaultId, null)
}
