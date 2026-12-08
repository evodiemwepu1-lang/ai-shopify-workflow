// Status names shared by the board, the work log, and the weekly wrap-up.
// Days-in-status still reports whatever the board says. These are the names
// this kit asks you to use so the log and the board can be compared.

export const STATUSES = Object.freeze([
  "Backlog",
  "In progress",
  "In review",
  "On test theme",
  "Done",
]);

export function canonicalStatus(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";
  const match = STATUSES.find((status) => status.toLowerCase() === trimmed.toLowerCase());
  return match ?? trimmed;
}

export function isKnownStatus(value) {
  const trimmed = String(value ?? "").trim();
  return STATUSES.some((status) => status.toLowerCase() === trimmed.toLowerCase());
}
