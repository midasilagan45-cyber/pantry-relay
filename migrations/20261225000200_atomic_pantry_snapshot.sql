-- Read the entire selected pantry in ONE MVCC statement. SECURITY INVOKER
-- deliberately preserves the existing authenticated RLS policies. No caller-
-- supplied user id, no new grants to the underlying tables, no admin bypass.
-- The existing list_my_pantries() is the only authorized invite-code projection.
create function public.get_pantry_snapshot(p_pantry uuid)
returns jsonb
language sql stable security invoker set search_path=''
as $$
  select jsonb_build_object(
    'pantry', jsonb_build_object('id', p.id, 'name', p.name, 'city', p.city,
      'join_code', p.join_code, 'is_demo', p.is_demo),
    'me', jsonb_build_object('user_id', me.user_id, 'display_name', me.display_name, 'role', me.role),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'display_name', m.display_name, 'role', m.role)
        order by m.display_name, m.user_id)
      from public.pantry_members m where m.pantry_id = p.id
    ), '[]'::jsonb),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'role_needed', s.role_needed,
        'starts_at', s.starts_at, 'ends_at', s.ends_at, 'capacity', s.capacity,
        'signups', coalesce((
          select jsonb_agg(jsonb_build_object('shift_id', su.shift_id, 'user_id', su.user_id,
            'display_name', su.display_name) order by su.display_name, su.user_id)
          from public.shift_signups su where su.shift_id = s.id and su.pantry_id = p.id
        ), '[]'::jsonb)) order by s.starts_at, s.id)
      from public.shifts s where s.pantry_id = p.id
    ), '[]'::jsonb),
    'inventory', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'quantity', i.quantity, 'unit', i.unit, 'expires_on', i.expires_on) order by i.name, i.id)
      from public.inventory_items i where i.pantry_id = p.id
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'household_label', r.household_label,
        'household_size', r.household_size, 'needs', r.needs, 'dietary', r.dietary,
        'status', r.status, 'created_at', r.created_at) order by r.created_at desc, r.id)
      from public.household_requests r where r.pantry_id = p.id
    ), '[]'::jsonb),
    'handoffs', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'author_id', h.author_id,
        'author_name', h.author_name, 'body', h.body, 'priority', h.priority,
        'created_at', h.created_at) order by h.created_at desc, h.id)
      from public.handoff_notes h where h.pantry_id = p.id
    ), '[]'::jsonb)
  )
  from public.list_my_pantries() p
  join public.pantry_members me on me.pantry_id = p.id and me.user_id = (select auth.uid())
  where p.id = p_pantry
$$;

revoke execute on function public.get_pantry_snapshot(uuid) from public, anon;
grant execute on function public.get_pantry_snapshot(uuid) to authenticated;
