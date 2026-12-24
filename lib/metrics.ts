import type { HouseholdRequest, InventoryItem, Shift, Snapshot } from "./types";

export type ExpiryState = "expired" | "soon" | "ok" | "none";

const DAY = 86_400_000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Parse a YYYY-MM-DD date as a local date (avoids UTC off-by-one). */
export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function daysUntil(expiresOn: string, now: Date = new Date()): number {
  return Math.round((parseDay(expiresOn).getTime() - startOfDay(now).getTime()) / DAY);
}

export function expiryState(item: Pick<InventoryItem, "expires_on">, now: Date = new Date(), soonDays = 5): ExpiryState {
  if (!item.expires_on) return "none";
  const n = daysUntil(item.expires_on, now);
  if (n < 0) return "expired";
  if (n <= soonDays) return "soon";
  return "ok";
}

export function openSlots(shift: Pick<Shift, "capacity" | "signups">): number {
  return Math.max(0, shift.capacity - shift.signups.length);
}

export function isMine(shift: Pick<Shift, "signups">, userId: string): boolean {
  return shift.signups.some((s) => s.user_id === userId);
}

/** Active commitments overlap only when their half-open time ranges intersect. */
export function shiftConflict(target: Shift, shifts: Shift[], userId: string): boolean {
  return shifts.some(s => s.id !== target.id && isMine(s,userId)
    && new Date(s.starts_at) < new Date(target.ends_at)
    && new Date(target.starts_at) < new Date(s.ends_at));
}

/** Separate available date-priority stock from past-date items requiring review. */
export function stockAttention(items: InventoryItem[], now: Date = new Date()) {
  const sorted = items.filter(i => Number.isFinite(i.quantity) && i.quantity>0)
    .sort((a,b) => (a.expires_on ?? "9999").localeCompare(b.expires_on ?? "9999"));
  return {
    useFirst: sorted.filter(i => expiryState(i,now)==="soon"),
    review: sorted.filter(i => expiryState(i,now)==="expired")
  };
}

export interface Impact {
  shiftCoverage: number; // 0..1 of volunteer slots filled in upcoming shifts
  openSlots: number;
  uncoveredShifts: number;
  upcomingShifts: number;
  expiringSoon: number;
  expired: number;
  householdsWaiting: number;
  householdsServed: number;
  peopleServed: number;
  mealsEstimate: number;
  volunteers: number;
}

export function computeImpact(s: Pick<Snapshot, "shifts" | "inventory" | "requests" | "members">, now: Date = new Date()): Impact {
  const upcoming = s.shifts.filter((sh) => new Date(sh.ends_at).getTime() >= now.getTime());
  const capacity = upcoming.reduce((a, sh) => a + sh.capacity, 0);
  const filled = upcoming.reduce((a, sh) => a + Math.min(sh.capacity, sh.signups.length), 0);
  const attention=stockAttention(s.inventory,now);
  const served = s.requests.filter((r) => r.status === "picked_up");
  const peopleServed = served.reduce((a, r) => a + r.household_size, 0);
  return {
    shiftCoverage: capacity === 0 ? 1 : filled / capacity,
    openSlots: upcoming.reduce((a, sh) => a + openSlots(sh), 0),
    uncoveredShifts: upcoming.filter((sh) => sh.signups.length === 0).length,
    upcomingShifts: upcoming.length,
    expiringSoon: attention.useFirst.length,
    expired: attention.review.length,
    householdsWaiting: s.requests.filter((r) => r.status !== "picked_up").length,
    householdsServed: served.length,
    peopleServed,
    // A served household receives roughly 3 meals per person per day for 3 days.
    mealsEstimate: peopleServed * 9,
    volunteers: s.members.length,
  };
}

export function nextStatus(status: HouseholdRequest["status"]): HouseholdRequest["status"] {
  return status === "pending" ? "packed" : status === "packed" ? "picked_up" : "picked_up";
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
