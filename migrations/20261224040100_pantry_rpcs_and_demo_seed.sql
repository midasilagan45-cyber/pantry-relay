-- RPCs the app calls with backend.rpc(...): create / join a pantry, claim a shift atomically,
-- and seed a private sample pantry so a judge can explore realistic data in one click.

-- Create a pantry; the caller becomes its coordinator.
create function public.create_pantry(p_name text, p_city text, p_display_name text)
  returns public.pantries
  language plpgsql volatile security definer set search_path = ''
  as $$
  declare p public.pantries; uid text := (select auth.uid());
  begin
    if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
    insert into public.pantries (name, city, join_code, created_by)
      values (trim(p_name), coalesce(trim(p_city), ''), private.new_join_code(), uid)
      returning * into p;
    insert into public.pantry_members (pantry_id, user_id, display_name, role)
      values (p.id, uid, coalesce(nullif(trim(p_display_name), ''), 'Coordinator'), 'coordinator');
    return p;
  end $$;

-- Join an existing pantry with its invite code; the caller becomes a volunteer.
create function public.join_pantry(p_code text, p_display_name text)
  returns public.pantries
  language plpgsql volatile security definer set search_path = ''
  as $$
  declare p public.pantries; uid text := (select auth.uid());
  begin
    if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
    select * into p from public.pantries where join_code = upper(trim(p_code)) and not is_demo;
    if p.id is null then raise exception 'invite code not found' using errcode = 'P0002'; end if;
    insert into public.pantry_members (pantry_id, user_id, display_name, role)
      values (p.id, uid, coalesce(nullif(trim(p_display_name), ''), 'Volunteer'), 'volunteer')
      on conflict (pantry_id, user_id) do nothing;
    return p;
  end $$;

-- Claim a shift with a row lock so two volunteers cannot both take the last slot.
create function public.claim_shift(p_shift uuid)
  returns public.shift_signups
  language plpgsql volatile security definer set search_path = ''
  as $$
  declare s public.shifts; uid text := (select auth.uid()); taken int; r public.shift_signups;
  begin
    if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
    select * into s from public.shifts where id = p_shift for update;
    if s.id is null or s.pantry_id not in (select private.my_pantry_ids()) then
      raise exception 'shift not found' using errcode = 'P0002';
    end if;
    select count(*) into taken from public.shift_signups where shift_id = s.id;
    if taken >= s.capacity and not exists (select 1 from public.shift_signups where shift_id = s.id and user_id = uid) then
      raise exception 'shift is full' using errcode = 'P0001';
    end if;
    insert into public.shift_signups (shift_id, pantry_id, user_id, display_name)
      values (s.id, s.pantry_id, uid, coalesce(private.my_display_name(s.pantry_id), 'Volunteer'))
      on conflict (shift_id, user_id) do update set display_name = excluded.display_name
      returning * into r;
    return r;
  end $$;

-- Give the signed-in user their own private copy of a realistic sample pantry ("Riverside Community Pantry").
create function public.load_demo_pantry()
  returns public.pantries
  language plpgsql volatile security definer set search_path = ''
  as $$
  declare p public.pantries; uid text := (select auth.uid()); d date := current_date;
          s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid; s6 uuid;
  begin
    if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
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

revoke execute on function public.create_pantry(text, text, text) from public, anon;
revoke execute on function public.join_pantry(text, text) from public, anon;
revoke execute on function public.claim_shift(uuid) from public, anon;
revoke execute on function public.load_demo_pantry() from public, anon;
grant execute on function public.create_pantry(text, text, text) to authenticated;
grant execute on function public.join_pantry(text, text) to authenticated;
grant execute on function public.claim_shift(uuid) to authenticated;
grant execute on function public.load_demo_pantry() to authenticated;
