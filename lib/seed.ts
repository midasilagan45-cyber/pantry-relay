import type { Snapshot } from "./types";

export const DEMO_USER_ID = "demo-you";

function at(dayOffset: number, hhmm: string, base = new Date()): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function day(offset: number, base = new Date()): string {
  const d = new Date(base);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ago(hours: number, base = new Date()): string {
  return new Date(base.getTime() - hours * 3_600_000).toISOString();
}

/** Realistic sample data for "Riverside Community Pantry", dated relative to today. */
export function sampleSnapshot(pantryId = "demo-sample", base = new Date()): Snapshot {
  const su = (shift: string, user: string, name: string) => ({ shift_id: shift, user_id: user, display_name: name });
  return {
    pantry: { id: pantryId, name: "Riverside Community Pantry", city: "Riverside", join_code: "RIVER7", is_demo: true },
    me: { user_id: DEMO_USER_ID, display_name: "You", role: "coordinator" },
    members: [
      { user_id: DEMO_USER_ID, display_name: "You", role: "coordinator" },
      { user_id: "s-maria", display_name: "Maria L.", role: "volunteer" },
      { user_id: "s-james", display_name: "James O.", role: "volunteer" },
      { user_id: "s-aisha", display_name: "Aisha K.", role: "volunteer" },
      { user_id: "s-tom", display_name: "Tom B.", role: "volunteer" },
    ],
    shifts: [
      { id: "sh1", title: "Morning restock", role_needed: "Stocking", starts_at: at(0, "08:00", base), ends_at: at(0, "11:00", base), capacity: 3, signups: [su("sh1", "s-maria", "Maria L."), su("sh1", "s-james", "James O."), su("sh1", "s-aisha", "Aisha K.")] },
      { id: "sh2", title: "Client distribution", role_needed: "Front desk", starts_at: at(0, "12:00", base), ends_at: at(0, "16:00", base), capacity: 4, signups: [su("sh2", "s-maria", "Maria L."), su("sh2", "s-tom", "Tom B.")] },
      { id: "sh3", title: "Donation pickup run", role_needed: "Driver", starts_at: at(1, "09:00", base), ends_at: at(1, "12:00", base), capacity: 2, signups: [su("sh3", "s-james", "James O.")] },
      { id: "sh4", title: "Evening packing", role_needed: "Packing", starts_at: at(1, "17:00", base), ends_at: at(1, "20:00", base), capacity: 3, signups: [] },
      { id: "sh5", title: "Saturday market rescue", role_needed: "Sorting", starts_at: at(3, "13:00", base), ends_at: at(3, "17:00", base), capacity: 5, signups: [su("sh5", "s-aisha", "Aisha K."), su("sh5", "s-tom", "Tom B.")] },
      { id: "sh6", title: "Home delivery for seniors", role_needed: "Driver", starts_at: at(4, "10:00", base), ends_at: at(4, "13:00", base), capacity: 2, signups: [] },
    ],
    inventory: [
      { id: "i1", name: "Canned black beans", category: "Canned goods", quantity: 142, unit: "cans", expires_on: day(240, base) },
      { id: "i2", name: "Brown rice", category: "Grains", quantity: 38, unit: "bags", expires_on: day(300, base) },
      { id: "i3", name: "Whole milk", category: "Dairy", quantity: 16, unit: "cartons", expires_on: day(2, base) },
      { id: "i4", name: "Greek yogurt", category: "Dairy", quantity: 9, unit: "cups", expires_on: day(4, base) },
      { id: "i5", name: "Fresh spinach", category: "Produce", quantity: 12, unit: "bunches", expires_on: day(1, base) },
      { id: "i6", name: "Apples", category: "Produce", quantity: 60, unit: "pieces", expires_on: day(9, base) },
      { id: "i7", name: "Peanut butter", category: "Protein", quantity: 27, unit: "jars", expires_on: day(180, base) },
      { id: "i8", name: "Eggs", category: "Protein", quantity: 6, unit: "dozens", expires_on: day(6, base) },
      { id: "i9", name: "Baby formula", category: "Baby", quantity: 4, unit: "cans", expires_on: day(120, base) },
      { id: "i10", name: "Whole-wheat bread", category: "Bakery", quantity: 11, unit: "loaves", expires_on: day(-1, base) },
      { id: "i11", name: "Pasta", category: "Grains", quantity: 85, unit: "boxes", expires_on: day(400, base) },
      { id: "i12", name: "Tomato sauce", category: "Canned goods", quantity: 22, unit: "jars", expires_on: day(200, base) },
    ],
    requests: [
      { id: "r1", household_label: "Household #1042", household_size: 4, needs: "Weekly box + baby formula", dietary: "", status: "pending", created_at: ago(3, base) },
      { id: "r2", household_label: "Household #1043", household_size: 2, needs: "Weekly box", dietary: "Halal", status: "pending", created_at: ago(2, base) },
      { id: "r3", household_label: "Household #1044", household_size: 6, needs: "Large family box, extra rice", dietary: "", status: "packed", created_at: ago(5, base) },
      { id: "r4", household_label: "Household #1039", household_size: 1, needs: "Senior delivery", dietary: "Low sodium", status: "picked_up", created_at: ago(24, base) },
      { id: "r5", household_label: "Household #1045", household_size: 3, needs: "Weekly box", dietary: "Vegetarian", status: "pending", created_at: ago(0.7, base) },
      { id: "r6", household_label: "Household #1040", household_size: 5, needs: "Weekly box + diapers", dietary: "", status: "picked_up", created_at: ago(48, base) },
    ],
    handoffs: [
      { id: "h1", author_name: "Maria L.", body: "Fridge #2 runs warm. Move the milk to fridge #1 before the afternoon rush.", priority: "urgent", created_at: ago(6, base) },
      { id: "h2", author_name: "James O.", body: "Grocery partner confirmed 3 crates of produce for tomorrow's pickup run.", priority: "normal", created_at: ago(20, base) },
      { id: "h3", author_name: "Aisha K.", body: "Two families asked about gluten-free pasta. None in stock, add to the wish list.", priority: "normal", created_at: ago(28, base) },
    ],
  };
}

export function emptyPantry(id: string, name: string, city: string, displayName: string, joinCode: string): Snapshot {
  return {
    pantry: { id, name, city, join_code: joinCode, is_demo: false },
    me: { user_id: DEMO_USER_ID, display_name: displayName || "Coordinator", role: "coordinator" },
    members: [{ user_id: DEMO_USER_ID, display_name: displayName || "Coordinator", role: "coordinator" }],
    shifts: [],
    inventory: [],
    requests: [],
    handoffs: [],
  };
}
