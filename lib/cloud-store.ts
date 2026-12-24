import { backend } from "./backend";
import {
  StoreError,
  type Pantry,
  type PantryStore,
  type Snapshot,
} from "./types";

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
  constructor(private readonly expectedUserId?: string, private readonly client=backend) {}

  private async userId(): Promise<string> {
    const { data } = await this.client().auth.getSession();
    const id = data?.session?.user?.id;
    if (!id) throw new StoreError("Please sign in first.");
    if (this.expectedUserId && id!==this.expectedUserId) throw new StoreError("Your sign-in changed. Return to the sign-in screen before making changes.");
    return id;
  }

  async listPantries(): Promise<Pantry[]> {
    await this.userId();
    const { data, error } = await this.client().rpc("list_my_pantries");
    if (error) fail(error, "Could not load your pantries");
    return (data ?? []) as Pantry[];
  }

  async load(pantryId: string): Promise<Snapshot> {
    const uid = await this.userId();
    // One RLS-preserving database statement, rather than independently
    // committed requests that can mix membership, stock and request states.
    const { data, error } = await this.client().rpc("get_pantry_snapshot", { p_pantry: pantryId });
    if (error) fail(error, "Could not load this pantry");
    const snapshot = data as Snapshot | null;
    if (!snapshot || snapshot.pantry?.id !== pantryId || snapshot.me?.user_id !== uid) {
      throw new StoreError("Pantry not found or membership changed. Please choose a pantry again.");
    }
    if (![snapshot.members, snapshot.shifts, snapshot.inventory, snapshot.requests, snapshot.handoffs].every(Array.isArray)) {
      throw new StoreError("The pantry response is incomplete. Please refresh.");
    }
    return { ...snapshot, inventory: snapshot.inventory.map(i => ({ ...i, quantity: Number(i.quantity) })) };
  }

  async createPantry(name: string, city: string, displayName: string): Promise<Pantry> {
    await this.userId();
    if (name.trim().length < 2) throw new StoreError("Please enter a pantry name (at least 2 characters).");
    const { data, error } = await this.client().rpc("create_pantry", { p_name: name, p_city: city, p_display_name: displayName });
    if (error) fail(error, "Could not create the pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async joinPantry(code: string, displayName: string): Promise<Pantry> {
    await this.userId();
    const { data, error } = await this.client().rpc("join_pantry", { p_code: code, p_display_name: displayName });
    if (error) fail(error, "Could not join the pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async loadSample(): Promise<Pantry> {
    await this.userId();
    const { data, error } = await this.client().rpc("load_demo_pantry");
    if (error) fail(error, "Could not load the sample pantry");
    return (Array.isArray(data) ? data[0] : data) as Pantry;
  }

  async claimShift(_pantryId: string, shiftId: string) {
    await this.userId();
    const { error } = await this.client().rpc("claim_shift", { p_shift: shiftId });
    if (error) fail(error, "Could not claim the shift");
  }

  async releaseShift(pantryId: string, shiftId: string) {
    const uid = await this.userId();
    const { error } = await this.client().from("shift_signups").delete().eq("pantry_id",pantryId).eq("shift_id", shiftId).eq("user_id", uid);
    if (error) fail(error, "Could not release the shift");
  }

  async addShift(pantryId: string, s: Parameters<PantryStore["addShift"]>[1]) {
    await this.userId();
    if (new Date(s.ends_at) <= new Date(s.starts_at)) throw new StoreError("The shift must end after it starts.");
    const { error } = await this.client().from("shifts").insert({ ...s, pantry_id: pantryId });
    if (error) fail(error, "Could not add the shift (only coordinators can add shifts)");
  }

  async deleteShift(pantryId: string, shiftId: string) {
    await this.userId();
    const { data,error } = await this.client().from("shifts").delete().eq("pantry_id",pantryId).eq("id", shiftId).select("id");
    if (error || !data?.length) fail(error, "Could not delete the shift");
  }

  async addItem(pantryId: string, item: Parameters<PantryStore["addItem"]>[1]) {
    await this.userId();
    if (!item.name.trim()) throw new StoreError("Please enter an item name.");
    const { error } = await this.client().from("inventory_items").insert({ ...item, name: item.name.trim(), pantry_id: pantryId });
    if (error) fail(error, "Could not add the item");
  }

  async adjustItem(pantryId: string, itemId: string, delta: number) {
    await this.userId();
    if (!Number.isFinite(delta) || delta === 0) throw new StoreError("Enter a valid stock adjustment.");
    const { error } = await this.client().rpc("adjust_inventory", {p_pantry: pantryId, p_item: itemId, p_delta: delta});
    if (error) fail(error, "Could not update the item");
  }

  async rotateInvite(pantryId: string) {
    await this.userId();
    const {error} = await this.client().rpc("rotate_invite_code", {p_pantry:pantryId});
    if(error) fail(error, "Could not rotate the invite code");
  }

  async deleteItem(pantryId: string, itemId: string) {
    await this.userId();
    const { data,error } = await this.client().from("inventory_items").delete().eq("pantry_id",pantryId).eq("id", itemId).select("id");
    if (error || !data?.length) fail(error, "Could not remove the item (only coordinators can remove items)");
  }

  async addRequest(pantryId: string, req: Parameters<PantryStore["addRequest"]>[1]) {
    await this.userId();
    const { error } = await this.client().from("household_requests").insert({ ...req, pantry_id: pantryId });
    if (error) fail(error, "Could not add the request");
  }

  async setRequestStatus(pantryId: string, requestId: string, status: Parameters<PantryStore["setRequestStatus"]>[2]) {
    await this.userId();
    const { data,error } = await this.client().from("household_requests").update({ status }).eq("pantry_id",pantryId).eq("id", requestId).select("id");
    if (error || !data?.length) fail(error, "Could not update the request");
  }

  async addHandoff(pantryId: string, body: string, priority: Parameters<PantryStore["addHandoff"]>[2]) {
    if (!body.trim()) throw new StoreError("Write a note before posting.");
    const uid = await this.userId();
    const { error } = await this.client().from("handoff_notes").insert({
      pantry_id: pantryId,
      author_id: uid,
      body: body.trim(),
      priority,
    });
    if (error) fail(error, "Could not post the note");
  }

  async deleteHandoff(pantryId: string, noteId: string) {
    await this.userId();
    const { data,error } = await this.client().from("handoff_notes").delete().eq("pantry_id",pantryId).eq("id", noteId).select("id");
    if (error || !data?.length) fail(error, "Could not delete the note");
  }
}
