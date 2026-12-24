import { nextStatus, shiftConflict } from "./metrics";
import { emptyPantry, DEMO_USER_ID, sampleSnapshot } from "./seed";
import { StoreError, type Pantry, type PantryStore, type Snapshot } from "./types";

const KEY = "pantryrelay.demo.v1";

interface DemoDb {
  pantries: Record<string, Snapshot>;
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function code(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

/**
 * Demo store: keeps everything in the browser's localStorage so the whole app
 * works instantly with no account and no AWS credentials. Mirrors the rules the
 * Amplify backend enforces with row-level security (capacity limits, own-signup only).
 */
export class DemoStore implements PantryStore {
  readonly kind = "demo" as const;
  private memory?: DemoDb;
  private storageUnavailable = false;

  private read(): DemoDb {
    if (typeof window === "undefined") return this.memory ?? { pantries: {} };
    if (this.storageUnavailable && this.memory) return this.memory;
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDb;
        if (parsed && parsed.pantries && typeof parsed.pantries === "object") { this.memory = parsed; return parsed; }
      }
    } catch {
      if (this.memory) { this.storageUnavailable = true; return this.memory; }
    }
    const sample = sampleSnapshot();
    const db = { pantries: { [sample.pantry.id]: sample } };
    this.write(db);
    return db;
  }

  private write(db: DemoDb) {
    this.memory = db;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(db));
    } catch {
      this.storageUnavailable = true; // preserve this session even when persistence is blocked
    }
  }

  private mutate(pantryId: string, fn: (s: Snapshot) => void): Snapshot {
    const db = this.read();
    const s = db.pantries[pantryId];
    if (!s) throw new StoreError("Pantry not found.");
    fn(s);
    this.write(db);
    return s;
  }

  async listPantries(): Promise<Pantry[]> {
    return Object.values(this.read().pantries).map((s) => s.pantry);
  }

  async load(pantryId: string): Promise<Snapshot> {
    const s = this.read().pantries[pantryId];
    if (!s) throw new StoreError("Pantry not found.");
    return structuredClone(s);
  }

  async createPantry(name: string, city: string, displayName: string): Promise<Pantry> {
    if (name.trim().length < 2) throw new StoreError("Please enter a pantry name (at least 2 characters).");
    const db = this.read();
    const id = uid("p");
    db.pantries[id] = emptyPantry(id, name.trim(), city.trim(), displayName.trim(), code());
    this.write(db);
    return db.pantries[id].pantry;
  }

  async joinPantry(joinCode: string): Promise<Pantry> {
    const found = Object.values(this.read().pantries).find((s) => s.pantry.join_code === joinCode.trim().toUpperCase());
    if (!found) throw new StoreError("No demo pantry has that invite code. Try RIVER7, or create a new pantry.");
    return found.pantry;
  }

  async loadSample(): Promise<Pantry> {
    const db = this.read();
    if (!db.pantries["demo-sample"]) {
      db.pantries["demo-sample"] = sampleSnapshot();
      this.write(db);
    }
    return db.pantries["demo-sample"].pantry;
  }

  async resetSample(): Promise<void> {
    const db = this.read();
    db.pantries["demo-sample"] = sampleSnapshot();
    this.write(db);
  }

  async claimShift(pantryId: string, shiftId: string) {
    this.mutate(pantryId, (s) => {
      const sh = s.shifts.find((x) => x.id === shiftId);
      if (!sh) throw new StoreError("Shift not found.");
      if (sh.signups.some((x) => x.user_id === DEMO_USER_ID)) return;
      if (new Date(sh.ends_at).getTime() <= Date.now()) throw new StoreError("This shift has ended.");
      if (sh.signups.length >= sh.capacity) throw new StoreError("That shift is already full.");
      const all = Object.values(this.read().pantries).filter(p=>p.pantry.is_demo===s.pantry.is_demo).flatMap(p => p.shifts);
      if (shiftConflict(sh, all, DEMO_USER_ID)) throw new StoreError("This shift overlaps one of your existing commitments.");
      sh.signups.push({ shift_id: shiftId, user_id: DEMO_USER_ID, display_name: s.me.display_name });
    });
  }

  async releaseShift(pantryId: string, shiftId: string) {
    this.mutate(pantryId, (s) => {
      const sh = s.shifts.find((x) => x.id === shiftId);
      if (sh) sh.signups = sh.signups.filter((x) => x.user_id !== DEMO_USER_ID);
    });
  }

  async addShift(pantryId: string, shift: Parameters<PantryStore["addShift"]>[1]) {
    if (new Date(shift.ends_at) <= new Date(shift.starts_at)) throw new StoreError("The shift must end after it starts.");
    this.mutate(pantryId, (s) => s.shifts.push({ ...shift, id: uid("sh"), signups: [] }));
  }

  async deleteShift(pantryId: string, shiftId: string) {
    this.mutate(pantryId, (s) => (s.shifts = s.shifts.filter((x) => x.id !== shiftId)));
  }

  async addItem(pantryId: string, item: Parameters<PantryStore["addItem"]>[1]) {
    if (!item.name.trim()) throw new StoreError("Please enter an item name.");
    if (!Number.isFinite(item.quantity) || item.quantity<0 || item.quantity>1e9) throw new StoreError("Enter a finite, nonnegative stock count.");
    this.mutate(pantryId, (s) => s.inventory.push({ ...item, name: item.name.trim(), id: uid("i") }));
  }

  async adjustItem(pantryId: string, itemId: string, delta: number) {
    this.mutate(pantryId, (s) => {
      const it = s.inventory.find((x) => x.id === itemId);
      if (!it) throw new StoreError("Item not found.");
      const next = it.quantity+delta;
      if (!Number.isFinite(delta) || delta === 0 || next<0 || next>1e9) throw new StoreError("The count changed or there is not enough available.");
      it.quantity=next;
    });
  }

  async deleteItem(pantryId: string, itemId: string) {
    this.mutate(pantryId, (s) => (s.inventory = s.inventory.filter((x) => x.id !== itemId)));
  }

  async addRequest(pantryId: string, req: Parameters<PantryStore["addRequest"]>[1]) {
    this.mutate(pantryId, (s) =>
      s.requests.unshift({ ...req, id: uid("r"), status: "pending", created_at: new Date().toISOString() }),
    );
  }

  async setRequestStatus(pantryId: string, requestId: string, status: Parameters<PantryStore["setRequestStatus"]>[2]) {
    this.mutate(pantryId, (s) => {
      const r = s.requests.find((x) => x.id === requestId);
      if (!r) throw new StoreError("Request not found.");
      if (status !== r.status && status !== nextStatus(r.status)) throw new StoreError("Move this request forward one step at a time.");
      r.status=status;
    });
  }

  async addHandoff(pantryId: string, body: string, priority: Parameters<PantryStore["addHandoff"]>[2]) {
    if (!body.trim()) throw new StoreError("Write a note before posting.");
    this.mutate(pantryId, (s) =>
      s.handoffs.unshift({ id: uid("h"), author_name: s.me.display_name, author_id: s.me.user_id, body: body.trim(), priority, created_at: new Date().toISOString() }),
    );
  }

  async deleteHandoff(pantryId: string, noteId: string) {
    this.mutate(pantryId, (s) => (s.handoffs = s.handoffs.filter((x) => x.id !== noteId)));
  }
}
