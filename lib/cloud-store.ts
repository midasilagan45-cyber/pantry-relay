import { backend } from "./backend";
import {
  StoreError,
  type HandoffNote,
  type HouseholdRequest,
  type InventoryItem,
  type Member,
  type Pantry,
  type PantryStore,
  type Shift,
  type Signup,
  type Snapshot,
} from "./types";

type Row = Record<string, unknown>;

function fail(error: { message?: string; code?: string } | null, fallback: string): never {
  const msg = error?.message ?? "";
  if (/shift is full/i.test(msg)) throw new StoreError("That shift is already full.");
  if (/invite code not found/i.test(msg)) throw new StoreError("No pantry has that invite code. Check it with your coordinator.");
  if (/sign in required/i.test(msg)) throw new StoreError("Please sign in first.");
  if (/shift has ended/i.test(msg)) throw new StoreError("This shift has ended.");
  if (/overlaps another commitment/i.test(msg)) throw new StoreError("This shift overlaps one of your existing commitments.");
  if (/stock adjustment exceeds/i.test(msg)) throw new StoreError("The stock count changed or there is not enough available. Refresh and try again.");
  if (/request must move forward/i.test(msg)) throw new StoreError("The request changed. Refresh and check its current status.");
  throw new StoreError(fallback);
}

/** Store backed by the AWS Amplify backend: Postgres tables + row-level security + auth. */
export class CloudStore implements PantryStore {
  readonly kind = "cloud" as const;

  private async userId(): Promise<string> {
    const { data } = await backend().auth.getSession();
    const id = data?.session?.user?.id;
    if (!id) throw new StoreError("Please sign in first.");
    return id;
  }

  async listPantries(): Promise<Pantry[]> {
    await this.userId();
    const { data, error } = await backend().rpc("list_my_pantries");
    if (error) fail(error, "Could not load your pantries");
    return (data ?? []) as Pantry[];
  }

  async load(pantryId: string): Promise<Snapshot> {
    const uid = await this.userId();
    const b = backend();
    const [p, m, sh, su, inv, rq, hn] = await Promise.all([
      b.rpc("list_my_pantries"),
      b.from("pantry_members").select("user_id, display_name, role").eq("pantry_id", pantryId),
      b.from("shifts").select("id, title, role_needed, starts_at, ends_at, capacity").eq("pantry_id", pantryId).order("starts_at"),
      b.from("shift_signups").select("shift_id, user_id, display_name").eq("pantry_id", pantryId),
      b.from("inventory_items").select("id, name, category, quantity, unit, expires_on").eq("pantry_id", pantryId).order("name"),
      b.from("household_requests").select("id, household_label, household_size, needs, dietary, status, created_at").eq("pantry_id", pantryId).order("created_at", { ascending: false }),
      b.from("handoff_notes").select("id, author_id, author_name, body, priority, created_at").eq("pantry_id", pantryId).order("created_at", { ascending: false }),
    ]);
    for (const r of [p, m, sh, su, inv, rq, hn]) if (r.error) fail(r.error, "Could not load this pantry");
    const selected = ((p.data ?? []) as Pantry[]).find(x => x.id === pantryId);
    if (!selected) throw new StoreError("Pantry not found or you are not a member.");
    const members = (m.data ?? []) as Member[];
    const me = members.find((x) => x.user_id === uid);
    if (!me) throw new StoreError("Membership changed. Please choose a pantry again.");
    const signups = (su.data ?? []) as Signup[];
    const shifts: Shift[] = ((sh.data ?? []) as Row[]).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      role_needed: String(r.role_needed),
      starts_at: String(r.starts_at),
      ends_at: String(r.ends_at),
      capacity: Number(r.capacity),
      signups: signups.filter((s) => s.shift_id === r.id),
    }));
    return {
      pantry: selected,
      me,
      members,
      shifts,
      inventory: ((inv.data ?? []) as Row[]).map((r) => ({ ...(r as unknown as InventoryItem), quantity: Number(r.quantity) })),
      requests: (rq.data ?? []) as HouseholdRequest[],
      handoffs: (hn.data ?? []) as HandoffNote[],
    };
  }

  async createPantry(name: string, city: string, displayName: string): Promise<Pantry> {
    if (name.trim().length < 2) throw new StoreError("Please enter a pantry name (at least 2 characters).");
    const { data, error } = await backend().rpc("create_pantry", { p_name: name, p_city: city, p_display_name: displayName });
    if (error) fail(error, "Could not create the pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async joinPantry(code: string, displayName: string): Promise<Pantry> {
    const { data, error } = await backend().rpc("join_pantry", { p_code: code, p_display_name: displayName });
    if (error) fail(error, "Could not join the pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async loadSample(): Promise<Pantry> {
    const { data, error } = await backend().rpc("load_demo_pantry");
    if (error) fail(error, "Could not load the sample pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async claimShift(_pantryId: string, shiftId: string) {
    const { error } = await backend().rpc("claim_shift", { p_shift: shiftId });
    if (error) fail(error, "Could not claim the shift");
  }

  async releaseShift(pantryId: string, shiftId: string) {
    const uid = await this.userId();
    const { error } = await backend().from("shift_signups").delete().eq("pantry_id",pantryId).eq("shift_id", shiftId).eq("user_id", uid);
    if (error) fail(error, "Could not release the shift");
  }

  async addShift(pantryId: string, s: Parameters<PantryStore["addShift"]>[1]) {
    if (new Date(s.ends_at) <= new Date(s.starts_at)) throw new StoreError("The shift must end after it starts.");
    const { error } = await backend().from("shifts").insert({ ...s, pantry_id: pantryId });
    if (error) fail(error, "Could not add the shift (only coordinators can add shifts)");
  }

  async deleteShift(pantryId: string, shiftId: string) {
    const { data,error } = await backend().from("shifts").delete().eq("pantry_id",pantryId).eq("id", shiftId).select("id");
    if (error || !data?.length) fail(error, "Could not delete the shift");
  }

  async addItem(pantryId: string, item: Parameters<PantryStore["addItem"]>[1]) {
    if (!item.name.trim()) throw new StoreError("Please enter an item name.");
    const { error } = await backend().from("inventory_items").insert({ ...item, name: item.name.trim(), pantry_id: pantryId });
    if (error) fail(error, "Could not add the item");
  }

  async adjustItem(pantryId: string, itemId: string, delta: number) {
    if (!Number.isFinite(delta) || delta === 0) throw new StoreError("Enter a valid stock adjustment.");
    const { error } = await backend().rpc("adjust_inventory", {p_pantry: pantryId, p_item: itemId, p_delta: delta});
    if (error) fail(error, "Could not update the item");
  }

  async rotateInvite(pantryId: string) {
    const {error} = await backend().rpc("rotate_invite_code", {p_pantry:pantryId});
    if(error) fail(error, "Could not rotate the invite code");
  }

  async deleteItem(pantryId: string, itemId: string) {
    const { data,error } = await backend().from("inventory_items").delete().eq("pantry_id",pantryId).eq("id", itemId).select("id");
    if (error || !data?.length) fail(error, "Could not remove the item (only coordinators can remove items)");
  }

  async addRequest(pantryId: string, req: Parameters<PantryStore["addRequest"]>[1]) {
    const { error } = await backend().from("household_requests").insert({ ...req, pantry_id: pantryId });
    if (error) fail(error, "Could not add the request");
  }

  async setRequestStatus(pantryId: string, requestId: string, status: Parameters<PantryStore["setRequestStatus"]>[2]) {
    const { data,error } = await backend().from("household_requests").update({ status }).eq("pantry_id",pantryId).eq("id", requestId).select("id");
    if (error || !data?.length) fail(error, "Could not update the request");
  }

  async addHandoff(pantryId: string, body: string, priority: Parameters<PantryStore["addHandoff"]>[2]) {
    if (!body.trim()) throw new StoreError("Write a note before posting.");
    const uid = await this.userId();
    const { error } = await backend().from("handoff_notes").insert({
      pantry_id: pantryId,
      author_id: uid,
      body: body.trim(),
      priority,
    });
    if (error) fail(error, "Could not post the note");
  }

  async deleteHandoff(pantryId: string, noteId: string) {
    const { data,error } = await backend().from("handoff_notes").delete().eq("pantry_id",pantryId).eq("id", noteId).select("id");
    if (error || !data?.length) fail(error, "Could not delete the note");
  }
}
