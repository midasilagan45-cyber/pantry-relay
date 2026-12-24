#!/usr/bin/env python3
"""Local-only integration tests of the real PostgreSQL migrations and RLS.

Simulates the managed auth adapter with a role + auth.uid() GUC on an empty
database. This does not emulate Amplify's HTTP gateway/authentication.
Never point at a production DB. Uses fresh, named, synthetic test databases.
"""
import concurrent.futures as cf
import json,os,subprocess,time,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
assert os.environ.get("PGHOST") in {"127.0.0.1","localhost"} or os.environ.get("PGHOST","").startswith("/"),"local test only"
assert os.environ.get("PANTRY_LOCAL_TEST")=="yes","explicit local fixture environment required"
PSQL=os.environ.get("PSQL","psql")
A="00000000-0000-0000-0000-000000000001";B="00000000-0000-0000-0000-000000000002"
S=lambda n:f"10000000-0000-0000-0000-{n:012d}"
I=lambda n:f"20000000-0000-0000-0000-{n:012d}"
R=lambda n:f"30000000-0000-0000-0000-{n:012d}"
def raw(db,sql,check=True):
    p=subprocess.run([PSQL,"-X","-qAt","-v","ON_ERROR_STOP=1","-d",db],input=sql,text=True,capture_output=True)
    if check and p.returncode:raise AssertionError(p.stderr+"\n"+sql[:200])
    return p
def actor(db,user,sql,check=True):
    role="anon" if user is None else "authenticated"
    return raw(db,f"begin; set local role {role}; set local request.jwt.claim.sub = '{user or ''}';\n{sql}\ncommit;",check)
def val(db,sql):return raw(db,sql).stdout.strip()
def valactor(db,user,sql):return actor(db,user,sql).stdout.strip()
def deny(db,user,sql):return actor(db,user,sql,False).returncode!=0
def race(db,query1,query2):
    with cf.ThreadPoolExecutor(max_workers=2) as ex:
        p=ex.submit(actor,db,*query1,False)
        time.sleep(.10)
        q=ex.submit(actor,db,*query2,False)
        return p.result(),q.result()
def setup(db,candidate):
    raw("postgres",f'create database "{db}";')
    raw(db,"""create schema auth;
      create table auth."user"(id text primary key);
      create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'') $$;
      grant usage on schema auth to authenticated,anon;
      grant execute on function auth.uid() to authenticated,anon;
      insert into auth."user"(id) values('owner'),('vol'),('vol2'),('multi'),('outsider'),('demo');""")
    files=sorted((ROOT/"migrations").glob("*.sql"))
    for file in files if candidate else files[:2]: raw(db,file.read_text())
    raw(db,f"""insert into public.pantries(id,name,join_code,created_by) values ('{A}','North pantry','NORTH77','owner'),('{B}','South pantry','SOUTH77','owner');
       insert into public.pantry_members(pantry_id,user_id,display_name,role) values
       ('{A}','owner','Alice','coordinator'),('{B}','owner','Alice','coordinator'),
       ('{A}','vol','Min','volunteer'),('{A}','vol2','Bo','volunteer'),('{A}','multi','Morgan','volunteer'),('{B}','multi','Morgan','volunteer');
       insert into public.shifts(id,pantry_id,title,starts_at,ends_at,capacity) values
       ('{S(1)}','{A}','One slot',now()+interval '1 day',now()+interval '1 day 1 hour',1),
       ('{S(2)}','{A}','Idempotent',now()+interval '2 days',now()+interval '2 days 1 hour',1),
       ('{S(3)}','{B}','Other pantry',now()+interval '3 days',now()+interval '3 days 1 hour',3),
       ('{S(4)}','{A}','Ended',now()-interval '2 days',now()-interval '1 day',3),
       ('{S(5)}','{A}','Commitment A',now()+interval '4 days',now()+interval '4 days 2 hours',5),
       ('{S(6)}','{B}','Commitment B',now()+interval '4 days 1 hour',now()+interval '4 days 3 hours',5),
       ('{S(7)}','{A}','Capacity edit',now()+interval '5 days',now()+interval '5 days 1 hour',3),
       ('{S(8)}','{A}','RPC race',now()+interval '6 days',now()+interval '6 days 1 hour',1);
       insert into public.inventory_items(id,pantry_id,name,quantity) values
       ('{I(1)}','{A}','Dry beans',5),('{I(2)}','{A}','Flour',5),('{I(3)}','{B}','Rice',5),('{I(4)}','{A}','Oats',5),('{I(5)}','{A}','Cans',5);
       insert into public.household_requests(id,pantry_id,household_label) values ('{R(1)}','{A}','Test #1'),('{R(2)}','{A}','Test #2');""")
def check(db,c):
    checks={}
    def add(name,ok,detail=None):checks[name]={"pass":bool(ok),"detail":detail}
    add("anonymous_rpc_denied",deny(db,None,"select public.create_pantry('x','', '');"))
    add("outsider_has_no_rows",valactor(db,'outsider','select count(*) from public.inventory_items;')=='0')
    add("cross_pantry_claim_denied",deny(db,'vol',f"select public.claim_shift('{S(3)}');"))
    add("volunteer_cannot_add_shift",deny(db,'vol',f"insert into public.shifts(pantry_id,title,starts_at,ends_at) values ('{A}','No',now(),now()+interval '1 hour');"))
    add("volunteer_cannot_escalate_role",deny(db,'vol',f"update public.pantry_members set role='coordinator' where user_id='vol';"))
    # Coordinator can invite new member, but volunteer cannot expose current code.
    if c:
        out=valactor(db,'vol',"select join_code from public.list_my_pantries();")
        add("volunteer_invite_hidden",out=='' and deny(db,'vol','select join_code from public.pantries;'))
        add("coordinator_can_read_invite",valactor(db,'owner',f"select join_code from public.list_my_pantries() where id='{A}';")=='NORTH77')
    else:
        out=valactor(db,'vol',f"select join_code from public.pantries where id='{A}';")
        add("volunteer_invite_hidden",out=='', 'readable' if out else 'hidden')
        add("coordinator_can_read_invite",valactor(db,'owner',f"select join_code from public.pantries where id='{A}';")=='NORTH77')
    # Direct insert on two concurrent connections against one last slot.
    def insert(u):return f"insert into public.shift_signups(shift_id,pantry_id,user_id) values('{S(1)}','{A}','{u}'); select pg_sleep(.35);"
    x,y=race(db,('vol',insert('vol')),('vol2',insert('vol2')))
    n=int(val(db,f"select count(*) from public.shift_signups where shift_id='{S(1)}'"))
    add("direct_signup_cannot_overbook",n<=1 and x.returncode!=0 and y.returncode!=0,{"count":n,"status":[x.returncode,y.returncode]})
    # Repeated claim by same volunteer at capacity.
    actor(db,'vol',f"select public.claim_shift('{S(2)}');")
    same=actor(db,'vol',f"select public.claim_shift('{S(2)}');",False)
    add("full_shift_claim_retry_is_idempotent",same.returncode==0)
    add("ended_shift_rejected",deny(db,'vol',f"select public.claim_shift('{S(4)}');"))
    actor(db,'multi',f"select public.claim_shift('{S(5)}');")
    add("overlapping_cross_pantry_shift_rejected",deny(db,'multi',f"select public.claim_shift('{S(6)}');"))
    actor(db,'vol',f"select public.claim_shift('{S(7)}');")
    actor(db,'vol2',f"select public.claim_shift('{S(7)}');")
    add("capacity_cannot_drop_below_signups",deny(db,'owner',f"update public.shifts set capacity=1 where id='{S(7)}';"))
    def claim():return f"select public.claim_shift('{S(8)}'); select pg_sleep(.30);"
    x,y=race(db,('vol',claim()),('vol2',claim()))
    n=int(val(db,f"select count(*) from public.shift_signups where shift_id='{S(8)}'"))
    add("last_slot_rpc_race",n==1 and sorted([x.returncode==0,y.returncode==0])==[False,True],{"count":n,"status":[x.returncode,y.returncode]})
    add("member_cannot_move_inventory_between_own_pantries",deny(db,'multi',f"update public.inventory_items set pantry_id='{B}' where id='{I(1)}';"))
    add("invalid_nonfinite_stock_rejected",deny(db,'vol',f"insert into public.inventory_items(pantry_id,name,quantity) values('{A}','nonfinite','NaN'::numeric);"))
    if c:
        add("cross_pantry_adjustment_rejected",deny(db,'vol',f"select public.adjust_inventory('{B}','{I(3)}',1);"))
        add("stock_underflow_rejected",deny(db,'vol',f"select public.adjust_inventory('{A}','{I(2)}',-6);"))
        def inc():return f"select public.adjust_inventory('{A}','{I(4)}',1); select pg_sleep(.30);"
    else:
        add("cross_pantry_adjustment_rejected",valactor(db,'vol',f"update public.inventory_items set quantity=6 where id='{I(3)}' returning id;")=='')
        # Previous UI clamps read-modify result to 0; it does not reject.
        r=actor(db,'vol',f"update public.inventory_items set quantity=greatest(0,quantity-6) where id='{I(2)}';",False)
        add("stock_underflow_rejected",r.returncode!=0)
        # Both independent clients read the original value, then wrote absolute
        # six. The second transaction may wait but still loses the first delta.
        def inc():return f"update public.inventory_items set quantity=6 where id='{I(4)}'; select pg_sleep(.30);"
    x,y=race(db,('vol',inc()),('vol2',inc()))
    n=val(db,f"select quantity from public.inventory_items where id='{I(4)}'")
    add("simultaneous_stock_changes_preserved",n=='7' and x.returncode==y.returncode==0,{"quantity":n,"status":[x.returncode,y.returncode]})
    add("no_request_status_skip",deny(db,'vol',f"update public.household_requests set status='picked_up' where id='{R(1)}';"))
    actor(db,'vol',f"update public.household_requests set status='packed' where id='{R(2)}';")
    actor(db,'vol',f"update public.household_requests set status='picked_up' where id='{R(2)}';")
    add("request_forward_sequence",val(db,f"select status from public.household_requests where id='{R(2)}'")=='picked_up')
    add("no_backwards_request",deny(db,'vol',f"update public.household_requests set status='pending' where id='{R(2)}';"))
    add("no_pre_fulfilled_insert",deny(db,'vol',f"insert into public.household_requests(pantry_id,household_label,status) values('{A}','Test','picked_up');"))
    # Duplicate private sample loads: two simultaneous transactions.
    def demo():return "select (public.load_demo_pantry()).id; select pg_sleep(.30);"
    x,y=race(db,('demo',demo()),('demo',demo()))
    n=int(val(db,"select count(*) from public.pantries where created_by='demo' and is_demo"))
    add("parallel_private_sample_creation_once",x.returncode==y.returncode==0 and n==1,{"count":n,"status":[x.returncode,y.returncode]})
    add("other_user_cannot_read_sample",valactor(db,'vol',"select count(*) from public.pantries where is_demo;")=='0')
    # A private fictional sample must not block a real shift at the same time.
    sid=val(db,"select s.id from public.shifts s join public.pantries p on p.id=s.pantry_id where p.is_demo and p.created_by='demo' and s.starts_at>now() and s.title='Evening packing' order by p.created_at limit 1;")
    raw(db,f"insert into public.pantry_members(pantry_id,user_id,display_name) values('{A}','demo','Demo'); insert into public.shifts(id,pantry_id,title,starts_at,ends_at,capacity) select '{S(9)}','{A}','Real shift',starts_at,ends_at,2 from public.shifts where id='{sid}';")
    demo_claim=actor(db,'demo',f"select public.claim_shift('{sid}');",False)
    real_claim=actor(db,'demo',f"select public.claim_shift('{S(9)}');",False)
    add("fictional_claim_does_not_block_real_shift",demo_claim.returncode==real_claim.returncode==0)
    if c:
        add("volunteer_cannot_rotate_invite",deny(db,'vol',f"select public.rotate_invite_code('{A}');"))
        code=valactor(db,'owner',f"select public.rotate_invite_code('{A}');")
        add("new_invite_rotates_and_joins",len(code)==16 and deny(db,'outsider',"select public.join_pantry('NORTH77','New');") and actor(db,'outsider',f"select public.join_pantry('{code}','New');",False).returncode==0)
    # No arbitrary production data: only fixture DB names generated locally.
    return checks
def main():
    raw("postgres","do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$; do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;")
    result={}
    for flag,name in [(False,"baseline"),(True,"candidate")]:
        db="pantry_"+name+"_"+uuid.uuid4().hex[:8];setup(db,flag)
        checks=check(db,flag);result[name]=checks
        print(name,f"{sum(x['pass'] for x in checks.values())}/{len(checks)}",flush=True)
        for k,v in checks.items():print("PASS" if v['pass'] else "FAIL",k,v['detail'] if v['detail'] is not None else "",flush=True)
    shared=set(result['baseline'])&set(result['candidate'])
    print("paired",len(shared),"baseline",sum(result['baseline'][k]['pass'] for k in shared),"candidate",sum(result['candidate'][k]['pass'] for k in shared))
    out=ROOT/"research-local"/"postgres-regression.json";out.write_text(json.dumps(result,indent=2))
    assert all(x["pass"] for x in result["candidate"].values())
if __name__=="__main__":main()
