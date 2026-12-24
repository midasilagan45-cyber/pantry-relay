-- PantryRelay schema for the AWS Amplify backend (managed Postgres + auth).
-- Multi-tenant: every row belongs to a pantry; access is limited to that pantry's members by RLS.

create schema if not exists private;

-- ---------- tables ----------
create table public.pantries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  city        text not null default '',
  join_code   text not null unique,
  is_demo     boolean not null default false,
  created_by  text not null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.pantry_members (
  pantry_id    uuid not null references public.pantries(id) on delete cascade,
  user_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  display_name text not null default 'Volunteer',
  role         text not null default 'volunteer' check (role in ('coordinator', 'volunteer')),
  joined_at    timestamptz not null default now(),
  primary key (pantry_id, user_id)
);
create index pantry_members_user_idx on public.pantry_members (user_id);

create table public.shifts (
  id          uuid primary key default gen_random_uuid(),
  pantry_id   uuid not null references public.pantries(id) on delete cascade,
  title       text not null,
  role_needed text not null default 'Floor volunteer',
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  capacity    int not null default 2 check (capacity between 1 and 50),
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index shifts_pantry_idx on public.shifts (pantry_id, starts_at);

create table public.shift_signups (
  shift_id     uuid not null references public.shifts(id) on delete cascade,
  pantry_id    uuid not null references public.pantries(id) on delete cascade,
  user_id      text not null default auth.uid(),
  display_name text not null default 'Volunteer',
  created_at   timestamptz not null default now(),
  primary key (shift_id, user_id)
);
create index shift_signups_pantry_idx on public.shift_signups (pantry_id);

create table public.inventory_items (
  id          uuid primary key default gen_random_uuid(),
  pantry_id   uuid not null references public.pantries(id) on delete cascade,
  name        text not null,
  category    text not null default 'Other',
  quantity    numeric not null default 0 check (quantity >= 0),
  unit        text not null default 'units',
  expires_on  date,
  updated_at  timestamptz not null default now()
);
create index inventory_pantry_idx on public.inventory_items (pantry_id);

create table public.household_requests (
  id              uuid primary key default gen_random_uuid(),
  pantry_id       uuid not null references public.pantries(id) on delete cascade,
  household_label text not null,
  household_size  int not null default 1 check (household_size between 1 and 20),
  needs           text not null default '',
  dietary         text not null default '',
  status          text not null default 'pending' check (status in ('pending', 'packed', 'picked_up')),
  created_at      timestamptz not null default now()
);
create index requests_pantry_idx on public.household_requests (pantry_id);

create table public.handoff_notes (
  id          uuid primary key default gen_random_uuid(),
  pantry_id   uuid not null references public.pantries(id) on delete cascade,
  author_id   text not null default auth.uid(),
  author_name text not null default 'Volunteer',
  body        text not null check (char_length(body) between 1 and 2000),
  priority    text not null default 'normal' check (priority in ('normal', 'urgent')),
  created_at  timestamptz not null default now()
);
create index handoff_pantry_idx on public.handoff_notes (pantry_id, created_at desc);

-- ---------- membership helpers (private schema: not exposed by the Data API) ----------
create function private.my_pantry_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select pantry_id from public.pantry_members where user_id = (select auth.uid()) $$;

create function private.is_coordinator(p uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.pantry_members
                      where pantry_id = p and user_id = (select auth.uid()) and role = 'coordinator') $$;

create function private.my_display_name(p uuid) returns text
  language sql stable security definer set search_path = ''
  as $$ select display_name from public.pantry_members
        where pantry_id = p and user_id = (select auth.uid()) $$;

create function private.new_join_code() returns text
  language plpgsql volatile set search_path = ''
  as $$ declare c text; begin
    loop
      c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      exit when not exists (select 1 from public.pantries where join_code = c);
    end loop;
    return c;
  end $$;

grant usage on schema private to authenticated;
grant execute on function private.my_pantry_ids() to authenticated;
grant execute on function private.is_coordinator(uuid) to authenticated;
grant execute on function private.my_display_name(uuid) to authenticated;

-- ---------- RLS ----------
alter table public.pantries enable row level security;
alter table public.pantry_members enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_signups enable row level security;
alter table public.inventory_items enable row level security;
alter table public.household_requests enable row level security;
alter table public.handoff_notes enable row level security;

create policy "members_read_pantry" on public.pantries for select to authenticated
  using (id in (select private.my_pantry_ids()));
create policy "coordinator_update_pantry" on public.pantries for update to authenticated
  using (private.is_coordinator(id)) with check (private.is_coordinator(id));

create policy "members_see_members" on public.pantry_members for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));

create policy "members_read_shifts" on public.shifts for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));
create policy "coordinator_insert_shifts" on public.shifts for insert to authenticated
  with check (private.is_coordinator(pantry_id));
create policy "coordinator_update_shifts" on public.shifts for update to authenticated
  using (private.is_coordinator(pantry_id)) with check (private.is_coordinator(pantry_id));
create policy "coordinator_delete_shifts" on public.shifts for delete to authenticated
  using (private.is_coordinator(pantry_id));

create policy "members_read_signups" on public.shift_signups for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));
create policy "claim_own_signup" on public.shift_signups for insert to authenticated
  with check (user_id = (select auth.uid()) and pantry_id in (select private.my_pantry_ids()));
create policy "release_own_signup" on public.shift_signups for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "members_read_inventory" on public.inventory_items for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));
create policy "members_insert_inventory" on public.inventory_items for insert to authenticated
  with check (pantry_id in (select private.my_pantry_ids()));
create policy "members_update_inventory" on public.inventory_items for update to authenticated
  using (pantry_id in (select private.my_pantry_ids())) with check (pantry_id in (select private.my_pantry_ids()));
create policy "coordinator_delete_inventory" on public.inventory_items for delete to authenticated
  using (private.is_coordinator(pantry_id));

create policy "members_read_requests" on public.household_requests for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));
create policy "members_insert_requests" on public.household_requests for insert to authenticated
  with check (pantry_id in (select private.my_pantry_ids()));
create policy "members_update_requests" on public.household_requests for update to authenticated
  using (pantry_id in (select private.my_pantry_ids())) with check (pantry_id in (select private.my_pantry_ids()));
create policy "coordinator_delete_requests" on public.household_requests for delete to authenticated
  using (private.is_coordinator(pantry_id));

create policy "members_read_handoffs" on public.handoff_notes for select to authenticated
  using (pantry_id in (select private.my_pantry_ids()));
create policy "members_write_handoffs" on public.handoff_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and pantry_id in (select private.my_pantry_ids()));
create policy "author_delete_handoff" on public.handoff_notes for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_coordinator(pantry_id));

-- ---------- grants (no direct insert on pantries/members: only through the RPCs below) ----------
grant select on public.pantries to authenticated;
grant update (name, city) on public.pantries to authenticated;
grant select on public.pantry_members to authenticated;
grant select, insert, update, delete on public.shifts to authenticated;
grant select, insert, delete on public.shift_signups to authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert, update, delete on public.household_requests to authenticated;
grant select, insert, delete on public.handoff_notes to authenticated;

-- ---------- keep signup names/pantry consistent ----------
create function private.signup_before_insert() returns trigger
  language plpgsql security definer set search_path = ''
  as $$ declare cap int; taken int; begin
    select s.capacity, s.pantry_id into cap, new.pantry_id from public.shifts s where s.id = new.shift_id;
    if cap is null then raise exception 'shift not found'; end if;
    select count(*) into taken from public.shift_signups where shift_id = new.shift_id;
    if taken >= cap then raise exception 'shift is full' using errcode = 'P0001'; end if;
    -- Only signed-in API callers get their stored name; migration seeds keep theirs.
    if (select auth.uid()) is not null and new.user_id = (select auth.uid()) then
      new.display_name := coalesce(private.my_display_name(new.pantry_id), 'Volunteer');
    end if;
    return new;
  end $$;
create trigger signup_before_insert before insert on public.shift_signups
  for each row execute procedure private.signup_before_insert();

create function private.handoff_before_insert() returns trigger
  language plpgsql security definer set search_path = ''
  as $$ begin
    if (select auth.uid()) is not null and new.author_id = (select auth.uid()) then
      new.author_name := coalesce(private.my_display_name(new.pantry_id), 'Volunteer');
    end if;
    return new;
  end $$;
create trigger handoff_before_insert before insert on public.handoff_notes
  for each row execute procedure private.handoff_before_insert();
