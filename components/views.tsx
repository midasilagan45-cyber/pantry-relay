"use client";

import { useState, type FormEvent } from "react";
import { Badge, Button, Card, Empty, Field, Input, Modal, Progress, Select, cx, fmtDay, fmtTime, timeAgo } from "./ui";
import { computeImpact, dayKey, daysUntil, expiryState, isMine, openSlots, shiftConflict, stockAttention } from "@/lib/metrics";
import type { HandoffNote, HouseholdRequest, InventoryItem, NewItem, NewRequest, NewShift, Priority, RequestStatus, Shift, Snapshot } from "@/lib/types";

export interface ViewProps {
  snap: Snapshot;
  run: (fn: () => Promise<void>, ok?: string) => Promise<boolean>;
  store: {
    claimShift(p: string, s: string): Promise<void>;
    releaseShift(p: string, s: string): Promise<void>;
    addShift(p: string, s: NewShift): Promise<void>;
    deleteShift(p: string, s: string): Promise<void>;
    addItem(p: string, i: NewItem): Promise<void>;
    adjustItem(p: string, i: string, d: number): Promise<void>;
    deleteItem(p: string, i: string): Promise<void>;
    addRequest(p: string, r: NewRequest): Promise<void>;
    setRequestStatus(p: string, r: string, s: RequestStatus): Promise<void>;
    addHandoff(p: string, b: string, pr: Priority): Promise<void>;
    deleteHandoff(p: string, n: string): Promise<void>;
  };
  go: (tab: Tab) => void;
}

export type Tab = "overview" | "shifts" | "inventory" | "households" | "handoffs";

const CATEGORIES = ["Produce", "Dairy", "Protein", "Grains", "Canned goods", "Bakery", "Baby", "Other"];

/* ---------------- Overview ---------------- */

export function Overview({ snap, go }: ViewProps) {
  const now = new Date();
  const impact = computeImpact(snap, now);
  const upcoming = snap.shifts
    .filter((s) => new Date(s.ends_at) >= now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 4);
  const urgent = snap.handoffs.filter((h) => h.priority === "urgent");
  const queues=stockAttention(snap.inventory,now);
  const attention=queues.useFirst;

  const stats = [
    { label: "Shift coverage", value: `${Math.round(impact.shiftCoverage * 100)}%`, sub: `${impact.openSlots} open slots`, tone: "text-brand-800 bg-brand-50" },
    { label: "Households waiting", value: impact.householdsWaiting, sub: "pending or packed", tone: "text-amber-800 bg-amber-50" },
    { label: "Expiring / expired", value: `${impact.expiringSoon} / ${impact.expired}`, sub: "use first / review separately", tone: "text-rose-800 bg-rose-50" },
    { label: "Meal equivalents (est.)", value: impact.mealsEstimate, sub: `${impact.peopleServed} people recorded across ${impact.householdsServed} completed requests`, tone: "text-sky-800 bg-sky-50" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className={cx("p-4", s.tone)}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{s.label}</p>
            <p className="mt-1 text-3xl font-extrabold">{s.value}</p>
            <p className="mt-1 text-xs opacity-75">{s.sub}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">Upcoming shift coverage</h3>
          <span className="text-sm text-stone-500">{impact.upcomingShifts} shifts · {impact.uncoveredShifts} with nobody signed up</span>
        </div>
        <div className="mt-3"><Progress value={impact.shiftCoverage} tone={impact.shiftCoverage < 0.6 ? "amber" : "brand"} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">Next shifts</h3>
            <button onClick={() => go("shifts")} className="text-sm font-semibold text-brand-700 hover:underline">Open shift board →</button>
          </div>
          {upcoming.length === 0 ? (
            <Empty title="No upcoming shifts" hint="Coordinators can add shifts on the shift board." />
          ) : (
            <ul className="divide-y divide-stone-100">
              {upcoming.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-sm text-stone-500">{fmtDay(s.starts_at)} · {fmtTime(s.starts_at)} – {fmtTime(s.ends_at)} · {s.role_needed}</p>
                  </div>
                  <div className="w-28"><Progress value={s.signups.length / s.capacity} tone={s.signups.length === 0 ? "amber" : "brand"} /></div>
                  <Badge tone={s.signups.length === 0 ? "amber" : openSlots(s) === 0 ? "green" : "stone"}>{s.signups.length}/{s.capacity} filled</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold">Use first · available stock</h3>
              <button onClick={() => go("inventory")} className="text-sm font-semibold text-brand-700 hover:underline">Inventory →</button>
            </div>
            {queues.review.length>0 && <p className="mb-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{queues.review.length} past-date item(s): hold for review, not the use-first queue.</p>}
            {attention.length === 0 ? <p className="text-sm text-stone-500">Nothing expiring in the next 5 days. 🎉</p> : (
              <ul className="space-y-2">
                {attention.slice(0, 5).map((i) => {
                  const st = expiryState(i, now);
                  return (
                    <li key={i.id} className="flex items-center justify-between text-sm">
                      <span>{i.name} <span className="text-stone-400">· {i.quantity} {i.unit}</span></span>
                      <Badge tone={st === "expired" ? "rose" : "amber"}>{st === "expired" ? "expired" : `${daysUntil(i.expires_on!, now)}d left`}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold">Urgent handoffs</h3>
              <button onClick={() => go("handoffs")} className="text-sm font-semibold text-brand-700 hover:underline">Log →</button>
            </div>
            {urgent.length === 0 ? <p className="text-sm text-stone-500">No urgent notes.</p> : urgent.map((h) => (
              <p key={h.id} className="mb-2 rounded-xl border-l-4 border-rose-400 bg-rose-50 px-3 py-2 text-sm text-rose-900">{h.body}</p>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Shifts ---------------- */

export function Shifts({ snap, run, store }: ViewProps) {
  const [open, setOpen] = useState(false);
  const coord = snap.me.role === "coordinator";
  const pid = snap.pantry.id;
  const sorted = [...snap.shifts].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const groups = new Map<string, Shift[]>();
  for (const s of sorted) groups.set(dayKey(s.starts_at), [...(groups.get(dayKey(s.starts_at)) ?? []), s]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Claim a slot to help. Full, ended or overlapping shifts cannot be claimed. You can release your own slot.</p>
        {coord && <Button onClick={() => setOpen(true)}>+ Add shift</Button>}
      </div>
      {sorted.length === 0 && <Empty title="No shifts yet" hint={coord ? "Add the first shift for your volunteers." : "Your coordinator hasn't added shifts yet."} />}
      {[...groups.entries()].map(([day, list]) => (
        <div key={day}>
          <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-stone-500">{fmtDay(list[0].starts_at)}</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((s) => {
              const mine = isMine(s, snap.me.user_id);
              const full = openSlots(s) === 0;
              const ended = new Date(s.ends_at) <= new Date();
              const conflict = shiftConflict(s,snap.shifts,snap.me.user_id);
              return (
                <Card key={s.id} className={cx("p-4", mine && "ring-2 ring-brand-500")}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{s.title}</p>
                      <p className="text-sm text-stone-500">{fmtTime(s.starts_at)} – {fmtTime(s.ends_at)}</p>
                    </div>
                    <Badge tone="violet">{s.role_needed}</Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress value={s.signups.length / s.capacity} tone={s.signups.length === 0 ? "amber" : "brand"} />
                    <span className="whitespace-nowrap text-sm font-semibold">{s.signups.length}/{s.capacity}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {s.signups.length === 0 && <span className="text-xs text-amber-700">Nobody signed up yet</span>}
                    {s.signups.map((x) => (
                      <span key={x.user_id} className={cx("rounded-full px-2 py-0.5 text-xs", x.user_id === snap.me.user_id ? "bg-brand-100 font-semibold text-brand-800" : "bg-stone-100 text-stone-600")}>
                        {x.user_id === snap.me.user_id ? "You" : x.display_name}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    {mine ? (
                      <Button variant="secondary" onClick={() => run(() => store.releaseShift(pid, s.id), "You released your slot.")}>Release my slot</Button>
                    ) : (
                      <Button disabled={full || ended || conflict} onClick={() => run(() => store.claimShift(pid, s.id), `You're signed up for ${s.title}.`)}>{ended?"Ended":full?"Full":conflict?"Time conflict":"Claim a slot"}</Button>
                    )}
                    {coord && <Button variant="ghost" onClick={() => run(() => store.deleteShift(pid, s.id), "Shift deleted.")}>Delete</Button>}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ))}
      {open && <ShiftModal onClose={() => setOpen(false)} onSave={(s) => run(() => store.addShift(pid, s), "Shift added.")} />}
    </div>
  );
}

function ShiftModal({ onClose, onSave }: { onClose: () => void; onSave: (s: NewShift) => Promise<boolean> }) {
  const today = new Date();
  const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = String(f.get("date"));
    const saved=await onSave({
      title: String(f.get("title")).trim(),
      role_needed: String(f.get("role")),
      starts_at: new Date(`${date}T${f.get("start")}`).toISOString(),
      ends_at: new Date(`${date}T${f.get("end")}`).toISOString(),
      capacity: Number(f.get("capacity")),
    });
    if(saved) onClose();
  }
  return (
    <Modal title="Add a shift" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Shift name"><Input name="title" required placeholder="e.g. Sunday distribution" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role needed">
            <Select name="role" defaultValue="Floor volunteer">
              {["Floor volunteer", "Front desk", "Stocking", "Packing", "Sorting", "Driver"].map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Volunteers needed"><Input name="capacity" type="number" min={1} max={50} defaultValue={3} required /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date"><Input name="date" type="date" defaultValue={d} required /></Field>
          <Field label="Starts"><Input name="start" type="time" defaultValue="09:00" required /></Field>
          <Field label="Ends"><Input name="end" type="time" defaultValue="12:00" required /></Field>
        </div>
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Add shift</Button></div>
      </form>
    </Modal>
  );
}

/* ---------------- Inventory ---------------- */

export function Inventory({ snap, run, store }: ViewProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const now = new Date();
  const pid = snap.pantry.id;
  const coord = snap.me.role === "coordinator";
  const cats = [...new Set(snap.inventory.map((i) => i.category))].sort();
  const rank = { expired: 0, soon: 1, ok: 2, none: 3 } as const;
  const items = snap.inventory
    .filter((i) => filter === "all" || (filter === "attention" ? i.quantity>0 && expiryState(i,now)==="soon" : filter==="review"? i.quantity>0 && expiryState(i,now)==="expired" : i.category === filter))
    .sort((a, b) => rank[expiryState(a, now)] - rank[expiryState(b, now)] || (a.expires_on ?? "9999").localeCompare(b.expires_on ?? "9999"));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["all", "attention", "review", ...cats] as string[]).map((c) => (
            <button key={c} aria-pressed={filter===c} onClick={() => setFilter(c)} className={cx("rounded-full px-3 py-1 text-sm font-semibold", filter === c ? "bg-brand-700 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50")}>
              {c === "all" ? "All" : c === "attention" ? "Use first" : c==="review" ? "Past-date review" : c}
            </button>
          ))}
        </div>
        <Button onClick={() => setOpen(true)}>+ Log donation</Button>
      </div>
      <p className="text-sm text-stone-600">Use first lists positive stock with approaching dates. Past-date items are a separate review queue; follow your pantry’s food-safety checks before distribution. Counts are not meals rescued.</p>
      {items.length === 0 ? <Empty title="No items here" hint="Log a donation to start tracking stock." /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr><th className="px-4 py-3">Item</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Quantity</th><th className="px-4 py-3">Expiry</th><th className="px-4 py-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((i: InventoryItem) => {
                const st = expiryState(i, now);
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3 font-semibold">{i.name}</td>
                    <td className="px-4 py-3 text-stone-600">{i.category}</td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1">
                        <button aria-label={`Decrease count for ${i.name}`} disabled={i.quantity<1} onClick={() => run(() => store.adjustItem(pid, i.id, -1))} className="h-7 w-7 rounded-lg bg-stone-100 font-bold hover:bg-stone-200">−</button>
                        <span className="w-20 text-center tabular-nums">{i.quantity} {i.unit}</span>
                        <button aria-label={`Increase ${i.name}`} onClick={() => run(() => store.adjustItem(pid, i.id, 1))} className="h-7 w-7 rounded-lg bg-stone-100 font-bold hover:bg-stone-200">+</button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {!i.expires_on ? <span className="text-stone-400">—</span> : st === "expired" ? <Badge tone="rose">Review {i.expires_on}</Badge> : st === "soon" ? <Badge tone="amber">{daysUntil(i.expires_on, now)} days · {i.expires_on}</Badge> : <Badge tone="green">{i.expires_on}</Badge>}
                    </td>
                    <td className="px-4 py-3 text-right">{coord && <button onClick={() => run(() => store.deleteItem(pid, i.id), "Item removed.")} className="text-xs font-semibold text-stone-400 hover:text-rose-600">Remove</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      {open && <ItemModal onClose={() => setOpen(false)} onSave={(i) => run(() => store.addItem(pid, i), "Donation logged.")} />}
    </div>
  );
}

function ItemModal({ onClose, onSave }: { onClose: () => void; onSave: (i: NewItem) => Promise<boolean> }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const saved=await onSave({
      name: String(f.get("name")),
      category: String(f.get("category")),
      quantity: Number(f.get("quantity")),
      unit: String(f.get("unit")) || "units",
      expires_on: String(f.get("expires")) || null,
    });
    if(saved) onClose();
  }
  return (
    <Modal title="Log a donation" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Item"><Input name="name" required placeholder="e.g. Canned corn" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Category"><Select name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Quantity"><Input name="quantity" type="number" min={0} step="any" defaultValue={10} required /></Field>
          <Field label="Unit"><Input name="unit" defaultValue="cans" /></Field>
        </div>
        <Field label="Expires on (optional)"><Input name="expires" type="date" /></Field>
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Log donation</Button></div>
      </form>
    </Modal>
  );
}

/* ---------------- Households ---------------- */

function nextHouseholdNumber(reqs: HouseholdRequest[]): number {
  const nums = reqs.map((r) => Number(r.household_label.match(/#(\d+)/)?.[1] ?? 0));
  return Math.max(1045, ...nums) + 1;
}

const COLS: { key: RequestStatus; label: string; next?: RequestStatus; action?: string }[] = [
  { key: "pending", label: "Requested", next: "packed", action: "Mark packed" },
  { key: "packed", label: "Packed", next: "picked_up", action: "Mark picked up" },
  { key: "picked_up", label: "Picked up" },
];

export function Households({ snap, run, store }: ViewProps) {
  const [open, setOpen] = useState(false);
  const pid = snap.pantry.id;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Move each household box along the queue. Use a household number, not a name. Do not include addresses, phone numbers or other identifying details.</p>
        <Button onClick={() => setOpen(true)}>+ New request</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLS.map((c) => {
          const list = snap.requests.filter((r: HouseholdRequest) => r.status === c.key);
          return (
            <div key={c.key} className="rounded-2xl bg-stone-100/70 p-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <h3 className="font-bold">{c.label}</h3>
                <Badge>{list.length}</Badge>
              </div>
              <div className="space-y-2">
                {list.length === 0 && <p className="px-1 py-6 text-center text-sm text-stone-400">Nothing here</p>}
                {list.map((r) => (
                  <Card key={r.id} className="p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{r.household_label}</p>
                      <span className="text-xs text-stone-500">{r.household_size} {r.household_size === 1 ? "person" : "people"}</span>
                    </div>
                    <p className="mt-1 text-sm text-stone-600">{r.needs}</p>
                    <div className="mt-2 flex items-center justify-between">
                      {r.dietary ? <Badge tone="blue">{r.dietary}</Badge> : <span />}
                      <span className="text-xs text-stone-400">{timeAgo(r.created_at)}</span>
                    </div>
                    {c.next && (
                      <Button variant="secondary" className="mt-3 w-full" onClick={() => run(() => store.setRequestStatus(pid, r.id, c.next!), `${r.household_label}: ${c.next === "packed" ? "packed" : "picked up"}.`)}>
                        {c.action} →
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {open && <RequestModal onClose={() => setOpen(false)} nextNumber={nextHouseholdNumber(snap.requests)} onSave={(r) => run(() => store.addRequest(pid, r), "Request added.")} />}
    </div>
  );
}

function RequestModal({ onClose, onSave, nextNumber }: { onClose: () => void; onSave: (r: NewRequest) => Promise<boolean>; nextNumber: number }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const saved=await onSave({
      household_label: String(f.get("label")).trim() || `Household #${nextNumber}`,
      household_size: Number(f.get("size")),
      needs: String(f.get("needs")).trim(),
      dietary: String(f.get("dietary")).trim(),
    });
    if(saved) onClose();
  }
  return (
    <Modal title="New household request" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Household number"><Input name="label" defaultValue={`Household #${nextNumber}`} /></Field>
          <Field label="People in household"><Input name="size" type="number" min={1} max={20} defaultValue={3} required /></Field>
        </div>
        <Field label="Needs"><Input name="needs" required placeholder="e.g. Weekly box + diapers" /></Field>
        <Field label="Dietary notes (optional)"><Input name="dietary" placeholder="e.g. Halal, vegetarian, low sodium" /></Field>
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Add request</Button></div>
      </form>
    </Modal>
  );
}

/* ---------------- Handoffs ---------------- */

export function Handoffs({ snap, run, store }: ViewProps) {
  const [priority, setPriority] = useState<Priority>("normal");
  const pid = snap.pantry.id;
  const notes = [...snap.handoffs].sort((a, b) => (a.priority === b.priority ? b.created_at.localeCompare(a.created_at) : a.priority === "urgent" ? -1 : 1));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = String(new FormData(form).get("body"));
    if(await run(() => store.addHandoff(pid, body, priority), "Handoff note posted for the next shift.")){
      form.reset();setPriority("normal");
    }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="h-fit p-5">
        <h3 className="font-bold">Leave a note for the next shift</h3>
        <form onSubmit={submit} className="mt-3 space-y-3">
          <textarea name="body" required maxLength={2000} rows={4} placeholder="What should the next crew know?" className="w-full rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-stone-300 focus:ring-2 focus:ring-brand-600 focus:outline-none" />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={priority === "urgent"} onChange={(e) => setPriority(e.target.checked ? "urgent" : "normal")} /> Mark urgent</label>
            <Button type="submit">Post note</Button>
          </div>
        </form>
      </Card>
      <div className="space-y-3 lg:col-span-2">
        {notes.length === 0 && <Empty title="No handoff notes yet" hint="Notes from earlier shifts will show up here." />}
        {notes.map((h: HandoffNote) => (
          <Card key={h.id} className={cx("p-4", h.priority === "urgent" && "border-l-4 border-rose-400")}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">{h.author_name.slice(0, 1)}</span>
                <span className="text-sm font-semibold">{h.author_name}</span>
                <span className="text-xs text-stone-400">{timeAgo(h.created_at)}</span>
                {h.priority === "urgent" && <Badge tone="rose">Urgent</Badge>}
              </div>
              {(snap.me.role==="coordinator" || h.author_id===snap.me.user_id) && <button onClick={() => run(() => store.deleteHandoff(pid, h.id), "Note deleted.")} className="text-xs font-semibold text-stone-400 hover:text-rose-600">Delete</button>}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-stone-700">{h.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
