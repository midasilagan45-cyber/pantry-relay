#!/usr/bin/env python3
"""Actual local PG consistency/authorization checks, not an Amplify HTTP test.
Run with loopback-only role shim, using immutable previous migrations vs candidate.
"""
import concurrent.futures as cf
import json,os,time,uuid
from pathlib import Path
import postgres_regression as pg
ROOT=Path(__file__).resolve().parents[1]
BASE=Path(os.environ.get("PANTRY_BASELINE_ROOT", ROOT.parents[1]/"pantry-relay"))
A,B=pg.A,pg.B
I,R,S=pg.I,pg.R,pg.S

def jsonactor(db,user,expr):
    v=pg.valactor(db,user,expr)
    return json.loads(v) if v else None

def legacy_snapshot(db,user,pantry,midway=lambda:None):
    """The same seven independent query boundaries in the previous client.
    Schedule one legal interleaving rather than claim every request tears.
    """
    p=jsonactor(db,user,f"select to_jsonb(t) from public.list_my_pantries() t where id='{pantry}';")
    inventory=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select id,name,category,quantity,unit,expires_on from inventory_items where pantry_id='{pantry}') q;")
    midway()
    members=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select user_id,display_name,role from pantry_members where pantry_id='{pantry}') q;")
    me=next((m for m in members if m["user_id"]==user),None)
    if not p or not me:return None
    shifts=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select id,title,role_needed,starts_at,ends_at,capacity from shifts where pantry_id='{pantry}') q;")
    signups=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select shift_id,user_id,display_name from shift_signups where pantry_id='{pantry}') q;")
    for s in shifts:s["signups"]=[x for x in signups if x["shift_id"]==s["id"]]
    requests=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select id,household_label,household_size,needs,dietary,status,created_at from household_requests where pantry_id='{pantry}') q;")
    handoffs=jsonactor(db,user,f"select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select id,author_id,author_name,body,priority,created_at from handoff_notes where pantry_id='{pantry}') q;")
    return dict(pantry=p,me=me,members=members,shifts=shifts,inventory=inventory,requests=requests,handoffs=handoffs)

def rpc_snapshot(db,user,pantry):
    return jsonactor(db,user,f"select public.get_pantry_snapshot('{pantry}');")

def check(db,new):
    results={}
    def add(key,ok,detail=None):results[key]={"pass":bool(ok),"detail":detail}
    get=rpc_snapshot if new else legacy_snapshot
    # Existing auth and tenant boundaries remain intact.
    owner=get(db,"owner",A);vol=get(db,"vol",A)
    add("coordinator_invite",owner["pantry"]["join_code"]=="NORTH77" and owner["me"]["role"]=="coordinator")
    add("volunteer_invite_masked",vol["pantry"]["join_code"]=="" and vol["me"]["role"]=="volunteer")
    add("isolated_membership",get(db,"vol",B) is None and get(db,"outsider",A) is None)
    add("empty_json_arrays",vol["handoffs"]==[] and isinstance(vol["shifts"],list))
    add("exact_payload_scope",set(vol)=={"pantry","me","members","shifts","inventory","requests","handoffs"} and
        {x["id"] for x in vol["inventory"]}=={I(1),I(2),I(4),I(5)} and
        {x["user_id"] for x in vol["members"]}=={"owner","vol","vol2","multi"})
    pg.actor(db,"vol",f"select public.claim_shift('{S(1)}');")
    claim=get(db,"vol",A)
    add("signups_nested_with_their_shift",next(s for s in claim["shifts"] if s["id"]==S(1))["signups"]==[{"shift_id":S(1),"user_id":"vol","display_name":"Min"}])
    # Admin fixtures: role can change between two independent requests.
    def demote():pg.raw(db,f"update pantry_members set role='volunteer' where pantry_id='{A}' and user_id='owner';")
    if new:
        demote();after=get(db,"owner",A)
    else:after=get(db,"owner",A,demote)
    add("role_demotion_does_not_mix_invite_and_role",after["me"]["role"]=="volunteer" and after["pantry"]["join_code"]=="",{"role":after["me"]["role"],"invite_exposed":bool(after["pantry"]["join_code"])})
    pg.raw(db,f"update pantry_members set role='coordinator' where pantry_id='{A}' and user_id='owner';")
    # Atomic operational transition committed between legacy SELECTs: stock
    # decrement and packed status are one business transaction.
    def pack():pg.actor(db,"vol",f"select public.adjust_inventory('{A}','{I(1)}',-2); update household_requests set status='packed' where id='{R(1)}';")
    if new:
        pack();snap=get(db,"vol",A)
    else:snap=get(db,"vol",A,pack)
    count=next(i["quantity"] for i in snap["inventory"] if i["id"]==I(1))
    state=next(r["status"] for r in snap["requests"] if r["id"]==R(1))
    add("no_torn_inventory_household_transition",(count,state) in {(5,"pending"),(3,"packed")},{"stock":count,"status":state})
    # Concurrent writer commits ten linked operations; each snapshot must
    # observe a state that actually exists, regardless of scheduling order.
    n=12
    pg.raw(db,f"insert into inventory_items(id,pantry_id,name,quantity) values('{I(99)}','{A}','Synthetic staging stock',{n});"+"".join(f"insert into household_requests(id,pantry_id,household_label) values('{R(100+i)}','{A}','Fictional stage {i}');" for i in range(n)))
    invalid=[];observed=set()
    def writer():
        for i in range(n):
            pg.actor(db,"vol2",f"select public.adjust_inventory('{A}','{I(99)}',-1); update household_requests set status='packed' where id='{R(100+i)}';")
            time.sleep(.025)
    with cf.ThreadPoolExecutor(max_workers=1) as ex:
        task=ex.submit(writer)
        while not task.done():
            snap=get(db,"vol",A)
            q=next(i["quantity"] for i in snap["inventory"] if i["id"]==I(99))
            packed=sum(r["status"]=="packed" for r in snap["requests"] if r["household_label"].startswith("Fictional stage "))
            observed.add((q,packed))
            if q+packed!=n:invalid.append((q,packed))
        task.result()
    add("concurrent_consistent_snapshots",not invalid and len(observed)>=2,{"distinct_states":len(observed),"invalid":invalid[:12]})
    pg.raw(db,f"delete from pantry_members where pantry_id='{A}' and user_id='vol';")
    add("revoked_member_gets_no_snapshot",get(db,"vol",A) is None)
    if new:
        metadata=pg.val(db,"select prosecdef::text || ':' || provolatile::text || ':' || coalesce(array_to_string(proconfig,','),'') from pg_proc where oid='public.get_pantry_snapshot(uuid)'::regprocedure;")
        add("stable_invoker_pinned_search_path",metadata.startswith("false:s:search_path="),metadata)
        add("anonymous_execute_denied",pg.deny(db,None,f"select public.get_pantry_snapshot('{A}');"))
        # Membership filtering is RLS, not authority supplied by RPC arguments.
        add("authenticated_without_subject_gets_no_data",pg.raw(db,f"begin; set local role authenticated; select public.get_pantry_snapshot('{A}'); commit;").stdout.strip()=="")
    else:
        add("stable_invoker_pinned_search_path",False,"prior uses independently committed queries, no snapshot RPC")
        # Anonymous cannot read the underlying protected resources.
        add("anonymous_execute_denied",pg.deny(db,None,"select * from pantry_members;"))
        add("authenticated_without_subject_gets_no_data",pg.raw(db,"begin; set local role authenticated; select count(*) from pantry_members; commit;").stdout.strip()=="0")
    return results

def main():
    mode=os.environ.get("PANTRY_SNAPSHOT_STAGE","baseline");new=mode=="candidate"
    # Both stages use the exact previous integrity migration; candidate adds
    # a fourth migration. Previous source isn't edited.
    pg.ROOT=ROOT if new else BASE
    pg.raw("postgres","do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$; do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;")
    db="snapshot_"+mode+"_"+uuid.uuid4().hex[:8];pg.setup(db,True)
    result=check(db,new)
    for k,v in result.items():print("PASS" if v["pass"] else "FAIL",k,v["detail"] or "",flush=True)
    print(mode,sum(v["pass"] for v in result.values()),"/",len(result),flush=True)
    (ROOT/"research-local").mkdir(exist_ok=True)
    (ROOT/"research-local"/("snapshot-"+mode+".json")).write_text(json.dumps(result,indent=2))
    if new:assert all(v["pass"] for v in result.values())
if __name__=="__main__":main()
