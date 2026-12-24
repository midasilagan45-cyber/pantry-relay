import { nextStatus, shiftConflict } from "./metrics";
import { emptyPantry, DEMO_USER_ID, sampleSnapshot } from "./seed";
import { StoreError, type Pantry, type PantryStore, type Snapshot } from "./types";

export const DEMO_STORAGE_KEY = "pantryrelay.demo.v1";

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
  private locksUnavailable = false;

  get persistence(): "shared" | "single-tab" | "session" {
    if (this.storageUnavailable) return "session";
    try {
      return !this.locksUnavailable && typeof window !== "undefined" && window.navigator?.locks ? "shared" : "single-tab";
    } catch { return "single-tab"; }
  }

  private seed(): DemoDb {
    const sample = sampleSnapshot();
    return { pantries: { [sample.pantry.id]: sample } };
  }

  private read(): DemoDb {
    if (typeof window === "undefined") return this.memory ?? this.seed();
    if (this.storageUnavailable) return this.memory ?? this.seed();
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDb;
        if (!parsed || !parsed.pantries || typeof parsed.pantries !== "object") throw new Error("Invalid saved demo");
        this.memory = parsed;
        return parsed;
      }
    } catch {
      // Do not overwrite unreadable/corrupt browser data. Switch to an
      // explicitly session-only copy so the user doesn't think it persisted.
      this.storageUnavailable = true;
      this.memory ??= this.seed();
      return this.memory;
    }
    const db = this.seed();
    this.write(db);
    return db;
  }

  private write(db: DemoDb) {
    this.memory = db;
    if (this.storageUnavailable || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
    } catch {
      this.storageUnavailable = true;
    }
  }

  // Web Locks serialize the entire read/validate/write operation across
  // same-origin tabs, including first-sample seed and resets. With no lock
  // support, the UI explicitly warns to use a single tab.
  private async transaction<T>(fn: (db: DemoDb) => T, write = false): Promise<T> {
    const execute = () => {
      const db = structuredClone(this.read());
      const result = fn(db);
      if (write) this.write(db);
      return structuredClone(result);
    };
    if (this.storageUnavailable || this.locksUnavailable || typeof window === "undefined") return execute();
    let locks: LockManager | undefined;
    try { locks = window.navigator?.locks; }
    catch { this.locksUnavailable = true; }
    if (!locks) return execute();
    let entered=false;
    try {
      return await locks.request(DEMO_STORAGE_KEY, { mode: "exclusive" }, () => {
        entered=true;
        return execute();
      });
    } catch (e) {
      // A failure *inside* the transaction must not cause a replay.
      if (entered) throw e;
      this.locksUnavailable=true;
      return execute();
    }
  }

  private mutate(pantryId: string, fn: (s: Snapshot, db: DemoDb) => void): Promise<Snapshot> {
    return this.transaction(db => {
      const s = db.pantries[pantryId];
      if (!s) throw new StoreError("Pantry not found.");
      fn(s, db);
      return s;
    }, true);
  }

  async listPantries(): Promise<Pantry[]> {
    return this.transaction(db => Object.values(db.pantries).map(s => s.pantry));
  }

  async load(pantryId: string): Promise<Snapshot> {
    return this.transaction(db => {
      const s = db.pantries[pantryId];
      if (!s) throw new StoreError("Pantry not found.");
      return s;
    });
  }

  async createPantry(name: string, city: string, displayName: string): Promise<Pantry> {
    if (name.trim().length < 2) throw new StoreError("Please enter a pantry name (at least 2 characters).");
    return this.transaction(db => {
      const id = uid("p");
      db.pantries[id] = emptyPantry(id, name.trim(), city.trim(), displayName.trim(), code());
      return db.pantries[id].pantry;
    }, true);
  }

  async joinPantry(joinCode: string): Promise<Pantry> {
    return this.transaction(db => {
      const found = Object.values(db.pantries).find(s => s.pantry.join_code === joinCode.trim().toUpperCase());
      if (!found) throw new StoreError("No demo pantry has that invite code. Try RIVER7, or create a new pantry.");
      return found.pantry;
    });
  }

  async loadSample(): Promise<Pantry> {
    return this.transaction(db => {
      db.pantries["demo-sample"] ??= sampleSnapshot();
      return db.pantries["demo-sample"].pantry;
    }, true);
  }

  async resetSample(): Promise<void> {
    await this.transaction(db => { db.pantries["demo-sample"] = sampleSnapshot(); }, true);
  }

  async claimShift(pantryId: string, shiftId: string) {
    await this.mutate(pantryId, (s, db) => {
      const sh = s.shifts.find((x) => x.id === shiftId);
      if (!sh) throw new StoreError("Shift not found.");
      if (sh.signups.some((x) => x.user_id === DEMO_USER_ID)) return;
      if (new Date(sh.ends_at).getTime() <= Date.now()) throw new StoreError("This shift has ended.");
      if (sh.signups.length >= sh.capacity) throw new StoreError("That shift is already full.");
      const all = Object.values(db.pantries).filter(p=>p.pantry.is_demo===s.pantry.is_demo).flatMap(p => p.shifts);
      if (shiftConflict(sh, all, DEMO_USER_ID)) throw new StoreError("This shift overlaps one of your existing commitments.");
      sh.signups.push({ shift_id: shiftId, user_id: DEMO_USER_ID, display_name: s.me.display_name });
    });
  }

  async releaseShift(pantryId: string, shiftId: string) {
    await this.mutate(pantryId, (s) => {
      const sh = s.shifts.find((x) => x.id === shiftId);
      if (sh) sh.signups = sh.signups.filter((x) => x.user_id !== DEMO_USER_ID);
    });
  }

  async addShift(pantryId: string, shift: Parameters<PantryStore["addShift"]>[1]) {
    if (new Date(shift.ends_at) <= new Date(shift.starts_at)) throw new StoreError("The shift must end after it starts.");
    await this.mutate(pantryId, (s) => s.shifts.push({ ...shift, id: uid("sh"), signups: [] }));
  }

  async deleteShift(pantryId: string, shiftId: string) {
    await this.mutate(pantryId, (s) => (s.shifts = s.shifts.filter((x) => x.id !== shiftId)));
  }

  async addItem(pantryId: string, item: Parameters<PantryStore["addItem"]>[1]) {
    if (!item.name.trim()) throw new StoreError("Please enter an item name.");
    if (!Number.isFinite(item.quantity) || item.quantity<0 || item.quantity>1e9) throw new StoreError("Enter a finite, nonnegative stock count.");
    await this.mutate(pantryId, (s) => s.inventory.push({ ...item, name: item.name.trim(), id: uid("i") }));
  }

  async adjustItem(pantryId: string, itemId: string, delta: number) {
    await this.mutate(pantryId, (s) => {
      const it = s.inventory.find((x) => x.id === itemId);
      if (!it) throw new StoreError("Item not found.");
      const next = it.quantity+delta;
      if (!Number.isFinite(delta) || delta === 0 || next<0 || next>1e9) throw new StoreError("The count changed or there is not enough available.");
      it.quantity=next;
    });
  }

  async deleteItem(pantryId: string, itemId: string) {
    await this.mutate(pantryId, (s) => (s.inventory = s.inventory.filter((x) => x.id !== itemId)));
  }

  async addRequest(pantryId: string, req: Parameters<PantryStore["addRequest"]>[1]) {
    await this.mutate(pantryId, (s) =>
      s.requests.unshift({ ...req, id: uid("r"), status: "pending", created_at: new Date().toISOString() }),
    );
  }

  async setRequestStatus(pantryId: string, requestId: string, status: Parameters<PantryStore["setRequestStatus"]>[2]) {
    await this.mutate(pantryId, (s) => {
      const r = s.requests.find((x) => x.id === requestId);
      if (!r) throw new StoreError("Request not found.");
      if (status !== r.status && status !== nextStatus(r.status)) throw new StoreError("Move this request forward one step at a time.");
      r.status=status;
    });
  }

  async addHandoff(pantryId: string, body: string, priority: Parameters<PantryStore["addHandoff"]>[2]) {
    if (!body.trim()) throw new StoreError("Write a note before posting.");
    await this.mutate(pantryId, (s) =>
      s.handoffs.unshift({ id: uid("h"), author_name: s.me.display_name, author_id: s.me.user_id, body: body.trim(), priority, created_at: new Date().toISOString() }),
    );
  }

  async deleteHandoff(pantryId: string, noteId: string) {
    await this.mutate(pantryId, (s) => (s.handoffs = s.handoffs.filter((x) => x.id !== noteId)));
  }
}
