-- restrict system generated insert columns
--
-- Write your SQL in this file before you apply or deploy it. A file that holds
-- only comments is still recorded as applied, and adding SQL to it afterwards
-- fails with a checksum mismatch.
--
-- Example: a table that each signed-in user can read and write only their own
-- rows of. Uncomment it and change the names, or replace it.
-- - A new table has no grants, so Data API requests to it fail with
--   permission denied until you grant a role.
-- - Keep row level security on, with a policy for each operation that you
--   grant. Grant anon only what signed-out visitors may read or write.
--
-- create table public.notes (
--   id       bigint generated always as identity primary key,
--   owner_id text not null default auth.uid(),
--   body     text not null
-- );
-- create index notes_owner_idx on public.notes (owner_id);
-- alter table public.notes enable row level security;
--
-- create policy "notes_select_own" on public.notes for select
--   to authenticated using ((select auth.uid()) = owner_id);
-- create policy "notes_insert_own" on public.notes for insert
--   to authenticated with check ((select auth.uid()) = owner_id);
-- create policy "notes_update_own" on public.notes for update
--   to authenticated using ((select auth.uid()) = owner_id)
--   with check ((select auth.uid()) = owner_id);
-- create policy "notes_delete_own" on public.notes for delete
--   to authenticated using ((select auth.uid()) = owner_id);
--
-- grant select, insert, update, delete on public.notes to authenticated;

-- Preserve RLS and existing row grants. Only the intended API payload
-- fields are insertable; database-owned primary keys and chronology use
-- their existing defaults. A cross-pantry caller cannot distinguish a
-- hidden existing key from an unused key by attempting a collision.
revoke insert on public.shifts, public.inventory_items, public.handoff_notes
  from authenticated, anon, public;

grant insert (pantry_id, title, role_needed, starts_at, ends_at, capacity)
  on public.shifts to authenticated;
grant insert (pantry_id, name, category, quantity, unit, expires_on)
  on public.inventory_items to authenticated;
grant insert (pantry_id, author_id, body, priority)
  on public.handoff_notes to authenticated;
