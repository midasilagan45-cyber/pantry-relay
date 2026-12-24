"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Card, Field, Input, Logo, cx } from "@/components/ui";
import { Handoffs, Households, Inventory, Overview, Shifts, type Tab } from "@/components/views";
import { backend, cloudEnabled } from "@/lib/backend";
import { CloudStore } from "@/lib/cloud-store";
import { DemoStore, DEMO_STORAGE_KEY } from "@/lib/demo-store";
import type { Pantry, PantryStore, Snapshot } from "@/lib/types";

type Mode = "demo" | "cloud";
type Session = { id: string; email: string; name: string } | null;
type RefreshResult = "loaded" | "failed" | "superseded";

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

function remembered(key: string): string | null {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
function remember(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch { /* privacy/browser policy may disallow preferences */ }
}
async function activeSession(): Promise<Session> {
  const { data, error } = await backend().auth.getSession();
  if (error) throw new Error("Could not verify your sign-in. Please try again.");
  const u=data?.session?.user;
  return u?.id ? { id:u.id, email:u.email??"", name:u.name??"" } : null;
}

export default function AppPage() {
  const demo = useMemo(() => new DemoStore(), []);
  const [mode, setMode] = useState<Mode | null>(null);
  const [session, setSession] = useState<Session>(null);
  const cloud=useMemo(()=>cloudEnabled && session?.id ? new CloudStore(session.id) : null,[session]);
  const [booted, setBooted] = useState(false);
  const [pantries, setPantries] = useState<Pantry[]>([]);
  const [pantryId, setPantryId] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [toast, setToast] = useState<{ text: string; error?: boolean; owner: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedScope,setLoadedScope] = useState("");
  const [listLoadedScope,setListLoadedScope] = useState("");
  const [listError,setListError]=useState("");
  const [loadError,setLoadError] = useState("");
  const [refreshingScope,setRefreshingScope] = useState("");
  const [demoPersistence,setDemoPersistence] = useState<DemoStore["persistence"]>("shared");
  const listScope=JSON.stringify([mode ?? "gate",session?.id ?? "local"]);
  const scope=JSON.stringify([listScope,pantryId ?? ""]);
  const selectionKey=mode==="demo" ? "pantryrelay.selected.demo" : `pantryrelay.selected.${session?.id ?? "none"}`;
  const latestScope=useRef("");
  const latestListScope=useRef("");
  const generation=useRef(0);
  const listGeneration=useRef(0);
  const busyRef=useRef(false);
  const pendingSync=useRef(false);
  const toastTimer=useRef<number|undefined>(undefined);
  useLayoutEffect(() => {
    latestScope.current=scope;
    generation.current++;
  },[scope]);
  useLayoutEffect(() => {
    latestListScope.current=listScope;
    listGeneration.current++;
  },[listScope]);
  const store: PantryStore = mode === "cloud" && cloud ? cloud : demo;

  const notify = useCallback((text: string, error = false) => {
    setToast({ text, error, owner:latestListScope.current });
    window.clearTimeout(toastTimer.current);
    toastTimer.current=window.setTimeout(() => setToast(null), 4500);
  }, []);
  const choosePantry = useCallback((id: string | null) => {
    // Drop the old private snapshot before the new selection is loaded.
    setSnap(null);setLoadedScope("");setLoadError("");setRefreshingScope("");
    setPantryId(id);
    remember(selectionKey,id ?? "picker");
  },[selectionKey]);
  const clearIdentity=useCallback(()=>{
    setSnap(null);setLoadedScope("");setPantries([]);setListLoadedScope("");setListError("");
    setLoadError("");setRefreshingScope("");setMode(null);setPantryId(null);setSession(null);
    setToast(null);window.clearTimeout(toastTimer.current);
    // This is a local gate reset, not sign-out of a possibly different
    // account that has just been opened in another tab.
    pendingSync.current=false;
  },[]);

  // Boot: a storage policy failure cannot prevent the app from opening.
  useEffect(() => {
    let active=true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const saved = remembered("pantryrelay.mode");
      if (params.get("demo") === "1" || saved === "demo" || !cloudEnabled) {
        if(active)setMode("demo");
      } else if (cloudEnabled) {
        try {
          const u=await activeSession();
          if (active && u) {setSession(u);setMode("cloud");}
        } catch { /* let the gate handle a missing/unavailable session */ }
      }
      if(active)setBooted(true);
    })();
    return ()=>{active=false;};
  }, []);

  const refreshList = useCallback(async ():Promise<Pantry[]|null> => {
    if(latestListScope.current!==listScope)return null;
    const token=++listGeneration.current;
    try {
      const list = await store.listPantries();
      if (latestListScope.current !== listScope || listGeneration.current!==token) return null;
      setPantries(list);setListLoadedScope(listScope);setListError("");
      if(mode==="demo")setDemoPersistence(demo.persistence);
      return list;
    } catch (e) {
      if(latestListScope.current===listScope && listGeneration.current===token){
        setPantries([]);setListLoadedScope("");setListError(errMsg(e));notify(errMsg(e), true);
      }
      return null;
    }
  }, [store, notify,listScope,mode,demo]);

  const refresh = useCallback(async ():Promise<RefreshResult> => {
    if (!pantryId || latestScope.current !== scope) return "superseded";
    const token=++generation.current;
    setRefreshingScope(scope);
    try {
      const result=await store.load(pantryId);
      if(latestScope.current !== scope || generation.current !== token) return "superseded";
      if(mode==="cloud" && result.me.user_id!==session?.id)throw new Error("Your sign-in changed. Return to My pantries or sign in again.");
      setSnap(result);setLoadedScope(scope);setLoadError("");
      if(mode==="demo")setDemoPersistence(demo.persistence);
      return "loaded";
    } catch (e) {
      if(latestScope.current !== scope || generation.current !== token) return "superseded";
      // A failed membership/read check is not an editable last-known view.
      setSnap(null);setLoadedScope("");setLoadError(errMsg(e));
      if(mode==="demo")setDemoPersistence(demo.persistence);
      return "failed";
    } finally {
      if(latestScope.current===scope && generation.current===token){
        setRefreshingScope("");
      }
    }
  }, [store, pantryId, scope,mode,session,demo]);

  useEffect(() => {
    if (!mode) return;
    let active=true;
    void (async () => {
      const list=await refreshList();
      if (!active || !list) return;
      const previous=remembered(selectionKey);
      if(previous==="picker")return;
      const restored=list.find(p=>p.id===previous);
      const first=restored ?? (mode==="demo" ? list.find(p=>p.is_demo) ?? list[0] : undefined);
      if(first)choosePantry(first.id);
    })();
    return () => {active=false;};
    // Restore only when sign-in mode or identity changes, not each selection.
  },[mode,listScope,selectionKey,refreshList,choosePantry]);

  const sync=useCallback(async ()=>{
    if(latestScope.current!==scope)return;
    if(busyRef.current){pendingSync.current=true;return;}
    if(mode==="cloud"){
      try{
        const current=await activeSession();
        if(latestScope.current!==scope)return;
        if(!current || current.id!==session?.id){clearIdentity();return;}
      }catch{
        if(latestScope.current===scope){
          setSnap(null);setLoadedScope("");setPantries([]);setListLoadedScope("");
          setLoadError("Could not verify your sign-in. Retry before making changes.");
          setListError("Could not verify your sign-in. Refresh the list to retry.");
        }
        return;
      }
    }
    const list=await refreshList();
    if(latestScope.current!==scope)return;
    if(busyRef.current){pendingSync.current=true;return;}
    if(list && pantryId && !list.some(p=>p.id===pantryId)){
      choosePantry(null);
      notify("That pantry is no longer available. Choose another pantry.",true);
      return;
    }
    if(pantryId)await refresh();
  },[scope,mode,session,refreshList,pantryId,refresh,choosePantry,notify,clearIdentity]);

  useEffect(() => {
    const t=window.setTimeout(() => void refresh(),0);
    const onFocus=()=>{if(listLoadedScope===listScope)void sync();};
    const onStorage=(event: StorageEvent)=>{
      if(event.key===DEMO_STORAGE_KEY || event.key===null)onFocus();
    };
    window.addEventListener("focus",onFocus);
    if(mode==="demo")window.addEventListener("storage",onStorage);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("focus",onFocus);
      window.removeEventListener("storage",onStorage);
    };
  },[refresh,mode,sync,listLoadedScope,listScope]);

  const run = useCallback(
    async (fn: () => Promise<void>, ok?: string):Promise<boolean> => {
      if(busyRef.current || latestScope.current!==scope) return false;
      // An accepted action supersedes a background read, not vice versa.
      // This handles the small interval before React disables the fieldset.
      generation.current++;
      setRefreshingScope("");
      busyRef.current=true;setBusy(true);
      try {
        if(mode==="cloud"){
          const current=await activeSession();
          if(latestScope.current!==scope)return false;
          if(!current || current.id!==session?.id){clearIdentity();return false;}
        }
        try {
          await fn();
        } catch(e) {
          if(latestScope.current===scope){
            // A network failure can have an uncertain outcome. Verify the
            // current state before suggesting that someone repeat a change.
            const result=await refresh();
            if(latestScope.current===scope)notify(`${errMsg(e)} ${result==="loaded" ? "Check the current pantry before retrying." : "Refresh before retrying."}`,true);
          }
          return false;
        }
        const result=await refresh();
        if(latestScope.current===scope){
          if(result==="failed")notify("Change saved, but the pantry could not be refreshed. Retry before changing it again.",true);
          else if(ok && result==="loaded")notify(ok);
        }
        return true;
      } catch(e){
        if(latestScope.current===scope){
          setSnap(null);setLoadedScope("");setLoadError(errMsg(e));notify(errMsg(e),true);
        }
        return false;
      } finally {
        busyRef.current=false;setBusy(false);
        if(pendingSync.current){pendingSync.current=false;if(latestScope.current===scope)void sync();}
      }
    },
    [refresh,notify,scope,mode,session,clearIdentity,sync]
  );

  function enterDemo() {
    remember("pantryrelay.mode","demo");
    setMode("demo");
  }

  async function leave() {
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);
    remember("pantryrelay.mode",null);
    remember(selectionKey,null);
    clearIdentity();
    try {
      if (mode === "cloud") await backend().auth.signOut();
    } catch { /* local gate already cleared */ }
    finally {busyRef.current=false;setBusy(false);}
  }

  if (!booted) return <div className="grid flex-1 place-items-center text-stone-500">Loading…</div>;

  if (!mode) {
    if(busy)return <div role="status" className="grid flex-1 place-items-center text-stone-500">Changing session…</div>;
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
  const editingDisabled=busy || refreshingScope===scope;
  const demoLabel=demoPersistence==="session" ? "Demo · session only" : demoPersistence==="single-tab" ? "Demo · single-tab storage" : "Demo · saved in this browser";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" aria-label="PantryRelay home"><Logo className="text-brand-900" /></Link>
          <Badge tone={mode === "demo" ? "amber" : "green"}>{mode === "demo" ? demoLabel : "Live · AWS Amplify backend"}</Badge>
          <div className="ml-auto flex items-center gap-2">
            {pantries.length > 0 && pantryId && (
              <select
                aria-label="Switch pantry"
                value={pantryId}
                onChange={(e) => choosePantry(e.target.value)}
                disabled={busy}
                className="max-w-[280px] rounded-xl bg-white px-3 py-2 text-sm font-semibold ring-1 ring-stone-300"
              >
                {pantries.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            {session && <span className="hidden text-sm text-stone-500 md:inline">{session.email}</span>}
            <Button variant="secondary" disabled={busy} onClick={leave}>{mode === "demo" ? "Exit demo" : "Sign out"}</Button>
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
            listReady={listLoadedScope===listScope}
            listError={listError}
            onRefresh={()=>void sync()}
            onOpen={choosePantry}
            onChanged={async (p) => {
              if(latestScope.current!==scope)return;
              const list=await refreshList();
              if(latestScope.current!==scope)return;
              if(list?.some(x=>x.id===p.id))choosePantry(p.id);
              else notify("Pantry saved, but the list could not be refreshed. Try refreshing.",true);
            }}
            store={store}
            notify={notify}
          />
        ) : !snap || !viewReady ? (
          <div className="py-20 text-center text-stone-500">{loadError ? <><p role="alert">{loadError}</p><div className="mt-3 flex justify-center gap-2"><Button onClick={() => void sync()}>Retry</Button><Button variant="secondary" onClick={()=>choosePantry(null)}>My pantries</Button></div></> : "Loading pantry…"}</div>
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
                {mode==="cloud" && snap.me.role==="coordinator" && !snap.pantry.is_demo && store.rotateInvite && <Button variant="secondary" disabled={editingDisabled} onClick={()=>{if(window.confirm("Rotate the invite code? Existing members keep access; the old code will stop working.")) void run(()=>store.rotateInvite!(snap.pantry.id),"Invite code rotated.");}}>Rotate invite</Button>}
                <Button variant="secondary" disabled={busy} onClick={() => choosePantry(null)}>My pantries</Button>
                {mode === "demo" && snap.pantry.is_demo && (
                  <Button variant="secondary" disabled={editingDisabled} onClick={() => {if(window.confirm("Reset only your sample data and restore current dates?")) void run(async () => { await demo.resetSample(); }, "Sample data reset.");}}>Reset sample data</Button>
                )}
              </div>
            </div>
            {snap.pantry.is_demo && <p className="mb-4 text-sm text-stone-600" role="note">Fictional sample data. Dates reflect when the sample was loaded; reset the browser sample to refresh them. No real people or measured outcomes.</p>}
            {mode==="demo" && demoPersistence!=="shared" && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="note">{demoPersistence==="session" ? "Browser storage is unavailable. Changes last only for this open session and will be lost when it closes." : "This browser cannot synchronize demo writes across tabs. Use a single tab to avoid overwriting changes."}</p>}
            {refreshingScope===scope && <p role="status" className="mb-2 text-sm text-stone-500">Refreshing pantry…</p>}
            <fieldset disabled={editingDisabled} aria-busy={editingDisabled} className={cx("min-w-0 border-0 p-0",editingDisabled && "opacity-70 transition-opacity")}>
              {tab === "overview" && <Overview snap={snap} run={run} store={store} go={setTab} />}
              {tab === "shifts" && <Shifts snap={snap} run={run} store={store} go={setTab} />}
              {tab === "inventory" && <Inventory snap={snap} run={run} store={store} go={setTab} />}
              {tab === "households" && <Households snap={snap} run={run} store={store} go={setTab} />}
              {tab === "handoffs" && <Handoffs snap={snap} run={run} store={store} go={setTab} />}
            </fieldset>
          </>
        )}
      </main>

      {toast && toast.owner===listScope && (
        <div role={toast.error?"alert":"status"} className={cx("fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg", toast.error ? "bg-rose-600" : "bg-stone-900")}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

/* ---------------- Sign-in gate ---------------- */

function Gate({ onDemo, onSignedIn }: { onDemo: () => void; onSignedIn: (s: NonNullable<Session>) => void }) {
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
      const current=await activeSession();
      if(!current)throw new Error(signup ? "Account created. Complete any required verification, then sign in." : "Sign-in could not be verified. Please try again.");
      onSignedIn(current);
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
              <button disabled={busy} onClick={() => { setSignup(!signup); setError(""); }} className="mt-3 w-full text-center text-sm font-semibold text-brand-700 hover:underline">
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
          <Button variant="accent" className="mt-3 w-full" disabled={busy} onClick={onDemo}>Explore the demo (no account needed)</Button>
        </Card>
      </div>
    </main>
  );
}

/* ---------------- Pick or create a pantry ---------------- */

function PantryPicker({ mode, pantries, listReady, listError, onRefresh, onOpen, onChanged, store, notify }: {
  mode: Mode;
  pantries: Pantry[];
  listReady: boolean;
  listError: string;
  onRefresh: () => void;
  onOpen: (id: string) => void;
  onChanged: (p: Pantry) => Promise<void>;
  store: PantryStore;
  notify: (t: string, e?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const pending=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function wrap(fn: () => Promise<Pantry>) {
    if(pending.current)return;
    pending.current=true;setBusy(true);
    try {
      const pantry=await fn();
      if(mounted.current)await onChanged(pantry);
    } catch (e) {
      if(mounted.current)notify(errMsg(e), true);
    } finally {
      pending.current=false;
      if(mounted.current)setBusy(false);
    }
  }
  return (
    <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
      <Card className="p-6 md:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-extrabold">Your pantries</h2><Button variant="secondary" disabled={busy} onClick={onRefresh}>Refresh list</Button></div>
        {!listReady ? <p className="mt-2 text-sm text-stone-600" role={listError?"alert":"status"}>{listError || "Loading your pantries…"}</p> : pantries.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">You aren&apos;t in a pantry yet. Load the sample pantry, create your own, or join one with an invite code.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {pantries.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span className="font-semibold">{p.name} {p.is_demo && <Badge tone="amber">sample</Badge>}</span>
                <Button variant="secondary" disabled={busy} onClick={() => onOpen(p.id)}>Open</Button>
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
