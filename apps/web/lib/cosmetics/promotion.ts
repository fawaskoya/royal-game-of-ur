// One global launch window. Temporary access never creates a purchase record.
export const START = Date.parse("2026-12-19T09:20:00Z");
export const END = Date.parse("2027-01-19T10:00:00Z");
export const OFFER = "All paid skins are free until 19 January 2027 at 10:00 UTC. No sign-up or automatic charge.";
export function freeMonth(now = Date.now()) {
  return now >= START && now < END;
}
