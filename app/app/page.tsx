"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Card, Field, Input, Logo, cx } from "@/components/ui";
import { Handoffs, Households, Inventory, Overview, Shifts, type Tab } from "@/components/views";
import { backend, cloudEnabled } from "@/lib/backend";
import { CloudStore } from "@/lib/cloud-store";
import { DemoStore } from "@/lib/demo-store";
import type { Pantry, PantryStore, Snapshot } from "@/lib/types";

type Mode = "demo" | "cloud";
type Session = { email: string; name: string } | null;

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "overview", label: "Overview", icon: "📊" },
  { key: "shifts", label: "Shifts", icon: "🗓️" },
  { key: "inventory", label: "Inventory", icon: "🥬" },
  { key: "households", label: "Households", icon: "📦" },
  { key: "handoffs", label: "Handoffs", icon: "📝" },
];

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}

export default function AppPage() {
  const demo = useMemo(() => new DemoStore(), []);
  const cloud = useMemo(() => (cloudEnabled ? new CloudStore() : null), []);
  const [mode, setMode] = useState<Mode | null>(null);
  const [session, setSession] = useState<Session>(null);
  const [booted, setBooted] = useState(false);
  const [pantries, setPantries] = useState<Pantry[]>([]);
  const [pantryId, setPantryId] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedScope,setLoadedScope] = useState("");
  const [loadError,setLoadError] = useState("");
  const scope=`${mode ?? "gate"}:${session?.email ?? "local"}:${pantryId ?? ""}`;
  const listScope=`${mode ?? "gate"}:${session?.email ?? "local"}`;
  const latestScope=useRef("");
  const latestListScope=useRef("");
  const generation=useRef(0);
  const busyRef=useRef(false);
  const toastTimer=useRef<number|undefined>(undefined);
  useLayoutEffect(() => {
    latestScope.current=scope;
    latestListScope.current=listScope;
    generation.current++;
  },[scope,listScope]);

  const store: PantryStore = mode === "cloud" && cloud ? cloud : demo;

  const notify = useCallback((text: string, error = false) => {
    setToast({ text, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current=window.setTimeout(() => setToast(null), 4500);
  }, []);

  // Boot: restore a previous choice, honour ?demo=1, or check an existing Amplify session.
  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const saved = window.sessionStorage.getItem("pantryrelay.mode");
      if (params.get("demo") === "1" || saved === "demo" || !cloudEnabled) {
        setMode("demo");
      } else if (cloudEnabled) {
        try {
          const { data } = await backend().auth.getSession();
          const u = data?.session?.user;
          if (u) {
            setSession({ email: u.email ?? "", name: u.name ?? "" });
            setMode("cloud");
          }
        } catch {
          /* no session */
        }
      }
      setBooted(true);
    })();
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const list = await store.listPantries();
      if (latestListScope.current !== listScope) return [];
      setPantries(list);
      return list;
    } catch (e) {
      notify(errMsg(e), true);
      return [];
    }
  }, [store, notify,listScope]);

  const refresh = useCallback(async () => {
    if (!pantryId || latestScope.current !== scope) return;
    const token=++generation.current;
    try {
      const result=await store.load(pantryId);
      if(latestScope.current !== scope || generation.current !== token) return;
      setSnap(result);
      setLoadedScope(scope);
      setLoadError("");
    } catch (e) {
      if(latestScope.current !== scope || generation.current !== token) return;
      setLoadError(errMsg(e));
      notify(errMsg(e), true);
    }
  }, [store, pantryId, notify,scope]);

  useEffect(() => {
    if (!mode) return;
    let active=true;
    void (async () => {
      const list=await refreshList();
      if (!active) return;
      if (mode==="demo" && !pantryId) {
        const sample=list.find(p=>p.is_demo) ?? list[0];
        if(sample) setPantryId(sample.id);
      }
    })();
    return () => {active=false;};
    // Restore only when the sign-in mode or identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[mode,session]);

  useEffect(() => {
    const t=window.setTimeout(() => void refresh(),0);
    const sync=()=>{if(!busyRef.current) void refresh();};
    window.addEventListener("focus",sync);
    if(mode==="demo")window.addEventListener("storage",sync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("focus",sync);
      window.removeEventListener("storage",sync);
    };
  },[refresh,mode]);

  const run = useCallback(
    async (fn: () => Promise<void>, ok?: string):Promise<boolean> => {
      if(busyRef.current || latestScope.current!==scope) return false;
      busyRef.current=true;
      setBusy(true);
      try {
        await fn();
        await refresh();
        if (ok && latestScope.current===scope) notify(ok);
        return true;
      } catch (e) {
        if(latestScope.current===scope) notify(errMsg(e),true);
        return false;
      } finally {
        busyRef.current=false;
        setBusy(false);
      }
    },
    [refresh,notify,scope]
  );

  function enterDemo() {
    window.sessionStorage.setItem("pantryrelay.mode", "demo");
    setMode("demo");
  }

  async function leave() {
    window.sessionStorage.removeItem("pantryrelay.mode");
    setSnap(null);setLoadedScope("");setPantries([]);setLoadError("");setMode(null);setPantryId(null);setSession(null);
    if (mode === "cloud") {
      try {
        await backend().auth.signOut();
      } catch {
        /* ignore */
      }
    }
  }

  if (!booted) return <div className="grid flex-1 place-items-center text-stone-500">Loading…</div>;

  if (!mode) {
    return (
      <Gate
        onDemo={enterDemo}
        onSignedIn={(s) => {
          setSession(s);
          setMode("cloud");
        }}
      />
    );
  }

  const viewReady = loadedScope===scope && snap?.pantry.id===pantryId;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" aria-label="PantryRelay home"><Logo className="text-brand-900" /></Link>
          <Badge tone={mode === "demo" ? "amber" : "green"}>{mode === "demo" ? "Demo · saved in this browser" : "Live · AWS Amplify backend"}</Badge>
          <div className="ml-auto flex items-center gap-2">
            {pantries.length > 0 && pantryId && (
              <select
                aria-label="Switch pantry"
                value={pantryId}
                onChange={(e) => setPantryId(e.target.value)}
                className="max-w-[280px] rounded-xl bg-white px-3 py-2 text-sm font-semibold ring-1 ring-stone-300"
              >
                {pantries.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            {session && <span className="hidden text-sm text-stone-500 md:inline">{session.email}</span>}
            <Button variant="secondary" onClick={leave}>{mode === "demo" ? "Exit demo" : "Sign out"}</Button>
          </div>
        </div>
        {pantryId && (
          <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                aria-current={tab === t.key ? "page" : undefined}
                className={cx("whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-semibold", tab === t.key ? "bg-brand-700 text-white" : "text-stone-600 hover:bg-stone-100")}
              >
                <span aria-hidden className="mr-1">{t.icon}</span>{t.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {!pantryId ? (
          <PantryPicker
            mode={mode}
            pantries={pantries}
            onOpen={setPantryId}
            onChanged={async (p) => {
              await refreshList();
              setPantryId(p.id);
            }}
            store={store}
            notify={notify}
          />
        ) : !snap || !viewReady ? (
          <div className="py-20 text-center text-stone-500">{loadError ? <><p role="alert">{loadError}</p><Button onClick={() => void refresh()} className="mt-3">Retry</Button></> : "Loading pantry…"}</div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">{snap.pantry.name}</h1>
                <p className="text-sm text-stone-500">
                  {snap.pantry.city && <>{snap.pantry.city} · </>}
                  {snap.members.length} members · signed in as {snap.me.display_name} ({snap.me.role})
                  {snap.me.role === "coordinator" && !snap.pantry.is_demo && <> · invite code <code className="rounded bg-stone-100 px-1.5 py-0.5 font-bold text-stone-700">{snap.pantry.join_code}</code></>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {mode==="cloud" && snap.me.role==="coordinator" && !snap.pantry.is_demo && store.rotateInvite && <Button variant="secondary" disabled={busy} onClick={()=>{if(window.confirm("Rotate the invite code? Existing members keep access; the old code will stop working.")) void run(()=>store.rotateInvite!(snap.pantry.id),"Invite code rotated.");}}>Rotate invite</Button>}
                {mode === "cloud" && <Button variant="secondary" onClick={() => setPantryId(null)}>My pantries</Button>}
                {mode === "demo" && snap.pantry.is_demo && (
                  <Button variant="secondary" disabled={busy} onClick={() => {if(window.confirm("Reset only your sample data and restore current dates?")) void run(async () => { await demo.resetSample(); }, "Sample data reset.");}}>Reset sample data</Button>
                )}
                {mode === "demo" && !snap.pantry.is_demo && <Button variant="secondary" onClick={() => setPantryId(null)}>My pantries</Button>}
              </div>
            </div>
            {snap.pantry.is_demo && <p className="mb-4 text-sm text-stone-600" role="note">Fictional sample data. Dates reflect when the sample was loaded; reset the browser sample to refresh them. No real people or measured outcomes.</p>}
            <fieldset disabled={busy} aria-busy={busy} className={cx("min-w-0 border-0 p-0",busy && "opacity-70 transition-opacity")}>
              {tab === "overview" && <Overview snap={snap} run={run} store={store} go={setTab} />}
              {tab === "shifts" && <Shifts snap={snap} run={run} store={store} go={setTab} />}
              {tab === "inventory" && <Inventory snap={snap} run={run} store={store} go={setTab} />}
              {tab === "households" && <Households snap={snap} run={run} store={store} go={setTab} />}
              {tab === "handoffs" && <Handoffs snap={snap} run={run} store={store} go={setTab} />}
            </fieldset>
          </>
        )}
      </main>

      {toast && (
        <div role={toast.error?"alert":"status"} className={cx("fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg", toast.error ? "bg-rose-600" : "bg-stone-900")}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

/* ---------------- Sign-in gate ---------------- */

function Gate({ onDemo, onSignedIn }: { onDemo: () => void; onSignedIn: (s: { email: string; name: string }) => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    const name = String(f.get("name") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const res = signup
        ? await backend().auth.signUp.email({ email, password, name: name || email.split("@")[0] })
        : await backend().auth.signIn.email({ email, password });
      if (res.error) throw new Error(res.error.message || "Sign-in failed. Check your email and password.");
      onSignedIn({ email, name });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bg-grid grid flex-1 place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex justify-center"><Logo className="text-xl text-brand-900" /></Link>
        <Card className="p-6">
          {cloudEnabled ? (
            <>
              <h1 className="text-xl font-extrabold">{signup ? "Create your account" : "Sign in to your pantry"}</h1>
              <p className="mt-1 text-sm text-stone-500">Accounts are handled by AWS Amplify Auth.</p>
              <form onSubmit={submit} className="mt-4 space-y-3">
                {signup && <Field label="Your name"><Input name="name" autoComplete="name" placeholder="e.g. Maria" /></Field>}
                <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
                <Field label="Password"><Input name="password" type="password" required minLength={8} autoComplete={signup ? "new-password" : "current-password"} /></Field>
                {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
                <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</Button>
              </form>
              <button onClick={() => { setSignup(!signup); setError(""); }} className="mt-3 w-full text-center text-sm font-semibold text-brand-700 hover:underline">
                {signup ? "Already have an account? Sign in" : "New here? Create an account"}
              </button>
              <div className="my-4 flex items-center gap-3 text-xs text-stone-400"><span className="h-px flex-1 bg-stone-200" />or<span className="h-px flex-1 bg-stone-200" /></div>
            </>
          ) : (
            <>
              <h1 className="text-xl font-extrabold">Welcome to PantryRelay</h1>
              <p className="mt-1 text-sm text-stone-500">This deployment is running in demo mode. Explore everything with realistic sample data.</p>
            </>
          )}
          <Button variant="accent" className="mt-3 w-full" onClick={onDemo}>Explore the demo (no account needed)</Button>
        </Card>
      </div>
    </main>
  );
}

/* ---------------- Pick or create a pantry ---------------- */

function PantryPicker({ mode, pantries, onOpen, onChanged, store, notify }: {
  mode: Mode;
  pantries: Pantry[];
  onOpen: (id: string) => void;
  onChanged: (p: Pantry) => Promise<void>;
  store: PantryStore;
  notify: (t: string, e?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function wrap(fn: () => Promise<Pantry>) {
    setBusy(true);
    try {
      await onChanged(await fn());
    } catch (e) {
      notify(errMsg(e), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
      <Card className="p-6 md:col-span-2">
        <h2 className="text-lg font-extrabold">Your pantries</h2>
        {pantries.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">You aren&apos;t in a pantry yet. Load the sample pantry, create your own, or join one with an invite code.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {pantries.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span className="font-semibold">{p.name} {p.is_demo && <Badge tone="amber">sample</Badge>}</span>
                <Button variant="secondary" onClick={() => onOpen(p.id)}>Open</Button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="accent" className="mt-4" disabled={busy} onClick={() => wrap(() => store.loadSample())}>Load the sample pantry (Riverside)</Button>
      </Card>
      <Card className="p-6">
        <h3 className="font-bold">Create a pantry</h3>
        <p className="text-sm text-stone-500">You become its coordinator and get an invite code for volunteers.</p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            wrap(() => store.createPantry(String(f.get("name")), String(f.get("city")), String(f.get("display"))));
          }}
        >
          <Field label="Pantry name"><Input name="name" required placeholder="e.g. Hope Street Pantry" /></Field>
          <Field label="City"><Input name="city" placeholder="e.g. Riverside" /></Field>
          <Field label="Your name"><Input name="display" placeholder="e.g. Maria" defaultValue={mode === "demo" ? "You" : ""} /></Field>
          <Button type="submit" disabled={busy} className="w-full">Create pantry</Button>
        </form>
      </Card>
      <Card className="p-6">
        <h3 className="font-bold">Join a pantry</h3>
        <p className="text-sm text-stone-500">Enter the invite code your coordinator shared.</p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            wrap(() => store.joinPantry(String(f.get("code")), String(f.get("display"))));
          }}
        >
          <Field label="Invite code"><Input name="code" required placeholder="e.g. RIVER7" className="uppercase" /></Field>
          <Field label="Your name"><Input name="display" placeholder="e.g. James" defaultValue={mode === "demo" ? "You" : ""} /></Field>
          <Button type="submit" variant="secondary" disabled={busy} className="w-full">Join pantry</Button>
        </form>
      </Card>
    </div>
  );
}
