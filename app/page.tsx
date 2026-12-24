import Link from "next/link";
import { Logo } from "@/components/ui";

const features = [
  { icon: "🗓️", title: "Shift board", text: "Volunteers claim open slots in one tap. Capacity is enforced in the database, so the last slot can't be double-booked." },
  { icon: "🥬", title: "Expiry-aware inventory", text: "Donated food is sorted by expiry date, with clear flags for items that expire soon or already expired." },
  { icon: "📦", title: "Household box queue", text: "Track each household from request to packed to picked up, including dietary notes like halal or low sodium." },
  { icon: "📝", title: "Shift handoff log", text: "Outgoing volunteers leave notes for the next crew. Urgent notes are pinned to the top." },
  { icon: "📈", title: "Impact dashboard", text: "Coordinators see shift coverage, open slots, households served and estimated meals in one glance." },
  { icon: "🔒", title: "Private by pantry", text: "Row-level security in the AWS Amplify Postgres backend keeps each pantry's data visible only to its own members." },
];

export default function Home() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo className="text-lg text-brand-900" />
        <nav className="flex items-center gap-2">
          <a href="#features" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100 sm:block">Features</a>
          <Link href="/app" className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-800">Open the app</Link>
        </nav>
      </header>

      <section className="bg-grid">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-2 md:py-24">
          <div>
            <span className="inline-flex rounded-full bg-brand-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-800">Social good · community food security</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-stone-900 md:text-5xl">
              Every volunteer shift, every donated meal, <span className="text-brand-700">handed off cleanly.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-stone-600">
              Small volunteer-run food pantries juggle sign-up sheets, group chats and paper logs. PantryRelay puts shifts, inventory,
              household boxes and handoff notes in one shared place, so food reaches families before it expires.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/app?demo=1" className="rounded-xl bg-accent-500 px-5 py-3 font-semibold text-white shadow-sm hover:bg-accent-600">Try the live demo</Link>
              <Link href="/app" className="rounded-xl bg-white px-5 py-3 font-semibold text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">Sign in / create a pantry</Link>
            </div>
            <p className="mt-3 text-sm text-stone-500">The demo needs no account and runs entirely in your browser.</p>
          </div>

          <div className="relative">
            <div className="rounded-3xl bg-white p-5 shadow-xl ring-1 ring-stone-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Riverside Community Pantry</p>
                  <p className="text-lg font-bold">Illustrative overview</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">Fictional sample</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  ["Shift coverage", "63%", "bg-brand-50 text-brand-800"],
                  ["Open slots", "8", "bg-amber-50 text-amber-800"],
                  ["Expiring soon", "3", "bg-rose-50 text-rose-800"],
                  ["Households served", "2", "bg-sky-50 text-sky-800"],
                ].map(([k, v, c]) => (
                  <div key={k} className={`rounded-2xl p-4 ${c}`}>
                    <p className="text-xs font-semibold opacity-80">{k}</p>
                    <p className="mt-1 text-2xl font-extrabold">{v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                {[
                  ["Client distribution", "12:00 – 16:00", "2 / 4 filled"],
                  ["Evening packing", "17:00 – 20:00", "0 / 3 filled"],
                ].map(([t, time, f]) => (
                  <div key={t} className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-sm">
                    <span className="font-semibold">{t}</span>
                    <span className="text-stone-500">{time}</span>
                    <span className="font-medium text-brand-700">{f}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl border-l-4 border-rose-400 bg-rose-50 px-3 py-2 text-sm text-rose-900">
                <b>Urgent handoff:</b> Fridge #2 runs warm. Move the milk to fridge #1.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="grid gap-4 rounded-3xl bg-brand-900 p-8 text-white md:grid-cols-3">
          <div>
            <p className="text-3xl font-extrabold">The problem</p>
          </div>
          <p className="text-brand-50 md:col-span-2">
            Community pantries are often run by rotating volunteers who never meet. When the morning crew doesn&apos;t know that the fridge runs warm,
            or that Saturday&apos;s shift has nobody signed up, fresh food is wasted and families wait longer. PantryRelay is built for that coordinator:
            one person, dozens of volunteers, and a clipboard that needs to become a shared, reliable record.
          </p>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-5 py-12">
        <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Everything a shift needs, in one relay</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl bg-white p-6 ring-1 ring-stone-200">
              <div className="text-3xl" aria-hidden>{f.icon}</div>
              <h3 className="mt-3 font-bold text-stone-900">{f.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-stone-200 py-8 text-center text-sm text-stone-500">
        PantryRelay · Built on AWS Amplify for the AWS Amplify Your Ideas hackathon · MIT licensed
      </footer>
    </main>
  );
}
