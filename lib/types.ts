// Shared domain types used by both the demo store (browser) and the Amplify backend store.

export type Role = "coordinator" | "volunteer";
export type RequestStatus = "pending" | "packed" | "picked_up";
export type Priority = "normal" | "urgent";

export interface Pantry {
  id: string;
  name: string;
  city: string;
  join_code: string;
  is_demo: boolean;
}

export interface Member {
  user_id: string;
  display_name: string;
  role: Role;
}

export interface Signup {
  shift_id: string;
  user_id: string;
  display_name: string;
}

export interface Shift {
  id: string;
  title: string;
  role_needed: string;
  starts_at: string; // ISO
  ends_at: string; // ISO
  capacity: number;
  signups: Signup[];
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expires_on: string | null; // YYYY-MM-DD
}

export interface HouseholdRequest {
  id: string;
  household_label: string;
  household_size: number;
  needs: string;
  dietary: string;
  status: RequestStatus;
  created_at: string;
}

export interface HandoffNote {
  id: string;
  author_name: string;
  author_id?: string;
  body: string;
  priority: Priority;
  created_at: string;
}

export interface Snapshot {
  pantry: Pantry;
  me: Member;
  members: Member[];
  shifts: Shift[];
  inventory: InventoryItem[];
  requests: HouseholdRequest[];
  handoffs: HandoffNote[];
}

export interface NewShift {
  title: string;
  role_needed: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
}

export interface NewItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expires_on: string | null;
}

export interface NewRequest {
  household_label: string;
  household_size: number;
  needs: string;
  dietary: string;
}

/** One interface, two implementations: localStorage demo and the AWS Amplify backend. */
export interface PantryStore {
  readonly kind: "demo" | "cloud";
  listPantries(): Promise<Pantry[]>;
  load(pantryId: string): Promise<Snapshot>;
  createPantry(name: string, city: string, displayName: string): Promise<Pantry>;
  joinPantry(code: string, displayName: string): Promise<Pantry>;
  loadSample(): Promise<Pantry>;
  claimShift(pantryId: string, shiftId: string): Promise<void>;
  releaseShift(pantryId: string, shiftId: string): Promise<void>;
  addShift(pantryId: string, shift: NewShift): Promise<void>;
  deleteShift(pantryId: string, shiftId: string): Promise<void>;
  addItem(pantryId: string, item: NewItem): Promise<void>;
  adjustItem(pantryId: string, itemId: string, delta: number): Promise<void>;
  deleteItem(pantryId: string, itemId: string): Promise<void>;
  addRequest(pantryId: string, req: NewRequest): Promise<void>;
  setRequestStatus(pantryId: string, requestId: string, status: RequestStatus): Promise<void>;
  addHandoff(pantryId: string, body: string, priority: Priority): Promise<void>;
  deleteHandoff(pantryId: string, noteId: string): Promise<void>;
  resetSample?(pantryId: string): Promise<void>;
  rotateInvite?(pantryId: string): Promise<void>;
}

export class StoreError extends Error {}
