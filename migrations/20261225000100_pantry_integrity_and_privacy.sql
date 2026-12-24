-- Upgrade in place. Do not rewrite an applied migration.
-- All external mutation paths use the same database invariants.

-- Only the claim RPC may add signups. The original row count check on a
-- separately granted direct INSERT path did not serialize concurrent claims.
drop policy "claim_own_signup" on public.shift_signups;
revoke insert on public.shift_signups from authenticated, anon, public;
drop policy "release_own_signup" on public.shift_signups;
create policy "release_own_signup" on public.shift_signups for delete to authenticated
  using (user_id = (select auth.uid()) and pantry_id in (select private.my_pantry_ids()));

create or replace function private.signup_before_insert() returns trigger
 language plpgsql security definer set search_path = ''
 as $$
 declare s public.shifts; taken int; uid text := (select auth.uid()); demo_owner boolean;
 begin
   select * into s from public.shifts where id = new.shift_id for update;
   if s.id is null then raise exception 'shift not found' using errcode = 'P0002'; end if;
   if new.pantry_id is distinct from s.pantry_id then
     raise exception 'signup pantry mismatch' using errcode = '23514';
   end if;
   -- A trusted seed RPC creates explicitly fictional volunteers only in its
   -- owner's isolated demo. API callers cannot insert signups directly.
   if uid is not null and new.user_id <> uid then
     select exists (select 1 from public.pantries p where p.id=s.pantry_id
                    and p.is_demo and p.created_by=uid) into demo_owner;
     if not demo_owner then raise exception 'signup owner mismatch' using errcode='42501'; end if;
   end if;
   select count(*) into taken from public.shift_signups where shift_id=s.id;
   if taken >= s.capacity then raise exception 'shift is full' using errcode='P0001'; end if;
   if uid is not null and new.user_id=uid then
     new.display_name := coalesce(private.my_display_name(s.pantry_id),'Volunteer');
   end if;
   return new;
 end $$;

create or replace function public.claim_shift(p_shift uuid)
 returns public.shift_signups
 language plpgsql volatile security definer set search_path = ''
 as $$
 declare uid text := (select auth.uid()); s public.shifts; result public.shift_signups;
 begin
   if uid is null then raise exception 'sign in required' using errcode='42501'; end if;
   -- Serialize a volunteer's claims across shifts/pantries, in addition to
   -- the shift row lock which serializes contention for individual slots.
   perform pg_advisory_xact_lock(hashtextextended('claim:' || uid,0));
   select * into s from public.shifts where id=p_shift
      and pantry_id in (select private.my_pantry_ids()) for update;
   if s.id is null then raise exception 'shift not found' using errcode='P0002'; end if;
   select * into result from public.shift_signups where shift_id=s.id and user_id=uid;
   if result.shift_id is not null then return result; end if; -- safe retry even if full
   if s.ends_at<=clock_timestamp() then raise exception 'shift has ended' using errcode='P0001'; end if;
   if exists (
     select 1 from public.shift_signups su join public.shifts other on other.id=su.shift_id
     where su.user_id=uid and su.shift_id<>s.id
       -- Fictional practice claims cannot block the real volunteer schedule.
       and (select is_demo from public.pantries where id=other.pantry_id) =
           (select is_demo from public.pantries where id=s.pantry_id)
       and other.starts_at<s.ends_at and s.starts_at<other.ends_at
   ) then raise exception 'shift overlaps another commitment' using errcode='P0001'; end if;
   if (select count(*) from public.shift_signups where shift_id=s.id)>=s.capacity then
     raise exception 'shift is full' using errcode='P0001';
   end if;
   insert into public.shift_signups (shift_id,pantry_id,user_id,display_name)
     values(s.id,s.pantry_id,uid,coalesce(private.my_display_name(s.pantry_id),'Volunteer'))
     returning * into result;
   return result;
 end $$;

-- Keep mutable fields narrow. A member of two pantries still must not be able
-- to move a row from one pantry to another by changing pantry_id or primary key.
revoke update on public.shifts from authenticated, anon, public;
grant update(title,role_needed,capacity) on public.shifts to authenticated;
create function private.check_capacity_change() returns trigger
 language plpgsql security definer set search_path=''
 as $$ begin
   if new.capacity < (select count(*) from public.shift_signups where shift_id=old.id) then
     raise exception 'capacity is smaller than existing signups' using errcode='23514';
   end if;
   return new;
 end $$;
create trigger check_capacity_change before update of capacity on public.shifts
 for each row execute procedure private.check_capacity_change();

-- A stock count must be finite and safely representable by the client.
alter table public.inventory_items add constraint sane_inventory_quantity
 check (quantity >= 0 and quantity <= 1000000000);
revoke update on public.inventory_items from authenticated, anon, public;
create function public.adjust_inventory(p_pantry uuid, p_item uuid, p_delta numeric)
 returns public.inventory_items
 language plpgsql volatile security definer set search_path=''
 as $$
 declare r public.inventory_items; uid text := (select auth.uid());
 begin
   if uid is null then raise exception 'sign in required' using errcode='42501'; end if;
   if p_delta is null or not (p_delta between -1000000000 and 1000000000) or p_delta=0 then
     raise exception 'invalid stock adjustment' using errcode='22023';
   end if;
   select * into r from public.inventory_items where id=p_item and pantry_id=p_pantry
     and pantry_id in (select private.my_pantry_ids()) for update;
   if r.id is null then raise exception 'item not found' using errcode='P0002'; end if;
   if not (r.quantity+p_delta between 0 and 1000000000) then
     raise exception 'stock adjustment exceeds available quantity or count limit' using errcode='23514';
   end if;
   update public.inventory_items set quantity=quantity+p_delta,updated_at=now()
     where id=r.id returning * into r;
   return r;
 end $$;

-- Requests cannot be moved between pantries, start fulfilled, skip packing,
-- or go backwards. A repeated status update is harmless.
revoke insert,update on public.household_requests from authenticated, anon, public;
grant insert(pantry_id,household_label,household_size,needs,dietary) on public.household_requests to authenticated;
grant update(status) on public.household_requests to authenticated;
create function private.check_request_status() returns trigger
 language plpgsql set search_path=''
 as $$ begin
   if new.status=old.status or (old.status='pending' and new.status='packed')
      or (old.status='packed' and new.status='picked_up') then return new; end if;
   raise exception 'request must move forward one step' using errcode='23514';
 end $$;
create trigger check_request_status before update of status on public.household_requests
 for each row execute procedure private.check_request_status();

-- Invite codes are credentials: only coordinators see the current value.
-- New codes have 64 bits of randomness. Existing codes remain valid until
-- deliberately rotated by their coordinator.
create or replace function private.new_join_code() returns text
 language plpgsql volatile set search_path=''
 as $$ declare c text; entropy text; begin
   loop
     entropy := replace(gen_random_uuid()::text,'-','');
     c := upper(substr(entropy,1,12)||substr(entropy,21,4));
     exit when not exists(select 1 from public.pantries where join_code=c);
   end loop;
   return c;
 end $$;
revoke select on public.pantries from authenticated, anon, public;
grant select(id,name,city,is_demo,created_at) on public.pantries to authenticated;

create function public.list_my_pantries()
 returns table (id uuid,name text,city text,join_code text,is_demo boolean)
 language sql stable security definer set search_path=''
 as $$
   select p.id,p.name,p.city,case when m.role='coordinator' then p.join_code else '' end,p.is_demo
   from public.pantries p join public.pantry_members m on p.id=m.pantry_id
   where m.user_id=(select auth.uid()) order by p.created_at
 $$;
create function public.rotate_invite_code(p_pantry uuid) returns text
 language plpgsql volatile security definer set search_path=''
 as $$ declare code text; begin
   if not private.is_coordinator(p_pantry) then raise exception 'coordinator required' using errcode='42501'; end if;
   update public.pantries set join_code=private.new_join_code()
      where id=p_pantry and not is_demo returning join_code into code;
   if code is null then raise exception 'pantry not found' using errcode='P0002'; end if;
   return code;
 end $$;

create or replace function public.join_pantry(p_code text,p_display_name text)
 returns public.pantries
 language plpgsql volatile security definer set search_path=''
 as $$
 declare p public.pantries; uid text := (select auth.uid());
 begin
   if uid is null then raise exception 'sign in required' using errcode='42501'; end if;
   select * into p from public.pantries where join_code=upper(trim(p_code)) and not is_demo;
   if p.id is null then raise exception 'invite code not found' using errcode='P0002'; end if;
   insert into public.pantry_members(pantry_id,user_id,display_name,role)
     values(p.id,uid,coalesce(nullif(trim(p_display_name),''),'Volunteer'),'volunteer')
     on conflict(pantry_id,user_id) do nothing;
   if not private.is_coordinator(p.id) then p.join_code := ''; end if;
   return p;
 end $$;

revoke execute on function public.adjust_inventory(uuid,uuid,numeric) from public,anon;
revoke execute on function public.list_my_pantries() from public,anon;
revoke execute on function public.rotate_invite_code(uuid) from public,anon;
grant execute on function public.adjust_inventory(uuid,uuid,numeric) to authenticated;
grant execute on function public.list_my_pantries() to authenticated;
grant execute on function public.rotate_invite_code(uuid) to authenticated;
-- Private functions used by RLS retain authenticated grants; trigger/internal
-- helpers are not callable by ordinary users.
revoke execute on function private.signup_before_insert() from public,anon,authenticated;
revoke execute on function private.check_capacity_change() from public,anon,authenticated;
revoke execute on function private.check_request_status() from public,anon,authenticated;
revoke execute on function private.handoff_before_insert() from public,anon,authenticated;
revoke execute on function private.new_join_code() from public,anon,authenticated;

-- Serialize creation of the private sample for this signed-in user.
create or replace function public.load_demo_pantry()
  returns public.pantries
  language plpgsql volatile security definer set search_path = ''
  as $$
  declare p public.pantries; uid text := (select auth.uid()); d date := current_date;
          s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid; s6 uuid;
  begin
    if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
    perform pg_advisory_xact_lock(hashtextextended('demo:' || uid,0));
    select pa.* into p from public.pantries pa
      join public.pantry_members m on m.pantry_id = pa.id
      where m.user_id = uid and pa.is_demo limit 1;
    if p.id is not null then return p; end if;

    insert into public.pantries (name, city, join_code, is_demo, created_by)
      values ('Riverside Community Pantry (sample)', 'Riverside', private.new_join_code(), true, uid)
      returning * into p;
    insert into public.pantry_members (pantry_id, user_id, display_name, role)
      values (p.id, uid, 'You', 'coordinator');

    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Morning restock', 'Stocking', (d + 0) + time '08:00', (d + 0) + time '11:00', 3) returning id into s1;
    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Client distribution', 'Front desk', (d + 0) + time '12:00', (d + 0) + time '16:00', 4) returning id into s2;
    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Donation pickup run', 'Driver', (d + 1) + time '09:00', (d + 1) + time '12:00', 2) returning id into s3;
    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Evening packing', 'Packing', (d + 1) + time '17:00', (d + 1) + time '20:00', 3) returning id into s4;
    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Saturday market rescue', 'Sorting', (d + 3) + time '13:00', (d + 3) + time '17:00', 5) returning id into s5;
    insert into public.shifts (pantry_id, title, role_needed, starts_at, ends_at, capacity) values
      (p.id, 'Home delivery for seniors', 'Driver', (d + 4) + time '10:00', (d + 4) + time '13:00', 2) returning id into s6;

    insert into public.shift_signups (shift_id, pantry_id, user_id, display_name) values
      (s1, p.id, 'sample-maria', 'Maria L.'), (s1, p.id, 'sample-james', 'James O.'), (s1, p.id, 'sample-aisha', 'Aisha K.'),
      (s2, p.id, 'sample-maria', 'Maria L.'), (s2, p.id, 'sample-tom', 'Tom B.'),
      (s3, p.id, 'sample-james', 'James O.'),
      (s5, p.id, 'sample-aisha', 'Aisha K.'), (s5, p.id, 'sample-tom', 'Tom B.');

    insert into public.inventory_items (pantry_id, name, category, quantity, unit, expires_on) values
      (p.id, 'Canned black beans', 'Canned goods', 142, 'cans', d + 240),
      (p.id, 'Brown rice', 'Grains', 38, 'bags', d + 300),
      (p.id, 'Whole milk', 'Dairy', 16, 'cartons', d + 2),
      (p.id, 'Greek yogurt', 'Dairy', 9, 'cups', d + 4),
      (p.id, 'Fresh spinach', 'Produce', 12, 'bunches', d + 1),
      (p.id, 'Apples', 'Produce', 60, 'pieces', d + 9),
      (p.id, 'Peanut butter', 'Protein', 27, 'jars', d + 180),
      (p.id, 'Eggs', 'Protein', 6, 'dozens', d + 6),
      (p.id, 'Baby formula', 'Baby', 4, 'cans', d + 120),
      (p.id, 'Whole-wheat bread', 'Bakery', 11, 'loaves', d - 1),
      (p.id, 'Pasta', 'Grains', 85, 'boxes', d + 400),
      (p.id, 'Tomato sauce', 'Canned goods', 22, 'jars', d + 200);

    insert into public.household_requests (pantry_id, household_label, household_size, needs, dietary, status, created_at) values
      (p.id, 'Household #1042', 4, 'Weekly box + baby formula', '', 'pending', now() - interval '3 hours'),
      (p.id, 'Household #1043', 2, 'Weekly box', 'Halal', 'pending', now() - interval '2 hours'),
      (p.id, 'Household #1044', 6, 'Large family box, extra rice', '', 'packed', now() - interval '5 hours'),
      (p.id, 'Household #1039', 1, 'Senior delivery', 'Low sodium', 'picked_up', now() - interval '1 day'),
      (p.id, 'Household #1045', 3, 'Weekly box', 'Vegetarian', 'pending', now() - interval '40 minutes'),
      (p.id, 'Household #1040', 5, 'Weekly box + diapers', '', 'picked_up', now() - interval '2 days');

    insert into public.handoff_notes (pantry_id, author_id, author_name, body, priority, created_at) values
      (p.id, 'sample-maria', 'Maria L.', 'Fridge #2 runs warm. Move the milk to fridge #1 before the afternoon rush.', 'urgent', now() - interval '6 hours'),
      (p.id, 'sample-james', 'James O.', 'Grocery partner confirmed 3 crates of produce for tomorrow''s pickup run.', 'normal', now() - interval '20 hours'),
      (p.id, 'sample-aisha', 'Aisha K.', 'Two families asked about gluten-free pasta. None in stock, add to the wish list.', 'normal', now() - interval '1 day 4 hours');
    return p;
  end $$;
