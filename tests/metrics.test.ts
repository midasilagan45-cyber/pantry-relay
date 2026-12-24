import { test } from "node:test";
import assert from "node:assert/strict";
import { computeImpact, daysUntil, expiryState, nextStatus, openSlots } from "../lib/metrics.ts";
import { sampleSnapshot } from "../lib/seed.ts";

const now = new Date(2026, 11, 24, 7, 0, 0);

test("expiry state flags expired and soon items", () => {
  assert.equal(expiryState({ expires_on: "2026-12-23" }, now), "expired");
  assert.equal(expiryState({ expires_on: "2026-12-24" }, now), "soon");
  assert.equal(expiryState({ expires_on: "2026-12-29" }, now), "soon");
  assert.equal(expiryState({ expires_on: "2026-12-30" }, now), "ok");
  assert.equal(expiryState({ expires_on: null }, now), "none");
  assert.equal(daysUntil("2026-12-26", now), 2);
});

test("open slots never go negative", () => {
  assert.equal(openSlots({ capacity: 3, signups: [{ shift_id: "a", user_id: "1", display_name: "a" }] }), 2);
  assert.equal(openSlots({ capacity: 1, signups: [{ shift_id: "a", user_id: "1", display_name: "a" }, { shift_id: "a", user_id: "2", display_name: "b" }] }), 0);
});

test("sample pantry impact numbers are consistent", () => {
  const s = sampleSnapshot("x", now);
  const i = computeImpact(s, now);
  assert.equal(i.upcomingShifts, 6);
  assert.equal(i.uncoveredShifts, 2);
  assert.equal(i.openSlots, 11);
  assert.equal(i.expired, 1);
  assert.equal(i.expiringSoon, 3);
  assert.equal(i.householdsServed, 2);
  assert.equal(i.peopleServed, 6);
  assert.equal(i.mealsEstimate, 54);
  assert.equal(i.householdsWaiting, 4);
  assert.ok(Math.abs(i.shiftCoverage - 8 / 19) < 1e-9);
});

test("household status moves forward only", () => {
  assert.equal(nextStatus("pending"), "packed");
  assert.equal(nextStatus("packed"), "picked_up");
  assert.equal(nextStatus("picked_up"), "picked_up");
});
