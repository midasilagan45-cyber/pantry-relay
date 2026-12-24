#!/usr/bin/env python3
"""Least-privilege insert checks from official Amplify Gen 3 v3 guidance.
Fresh synthetic PostgreSQL only, not the managed gateway or actual users.
"""
import json, os, re, uuid
from pathlib import Path
import postgres_regression as pg

ROOT=Path(__file__).resolve().parents[1]
A,B=pg.A,pg.B
S,I=pg.S,pg.I
H=lambda n:f"40000000-0000-0000-0000-{n:012d}"

def result(conn):
    sqlstate=re.search(r'ERROR:\s+([0-9A-Z]{5}):',conn.stderr)
    return "ok" if conn.returncode==0 else sqlstate.group(1) if sqlstate else "error"

def rollback_actor(db,user,sql):
    role="anon" if user is None else "authenticated"
    return pg.raw(db, "\\set VERBOSITY verbose\n"+
        f"begin; set local role {role}; set local request.jwt.claim.sub='{user or ''}';\n"+
        sql+"\nrollback;",False)

def main():
    pg.raw("postgres","do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$; do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;")
    db="insert_acl_"+uuid.uuid4().hex[:10]
    pg.setup(db,True)
    pg.raw(db,f"""
      insert into auth."user"(id) values('coord_a');
      insert into public.pantry_members(pantry_id,user_id,display_name,role)
        values('{A}','coord_a','Coordinator A','coordinator');
      insert into public.handoff_notes(id,pantry_id,author_id,body)
        values('{H(1)}','{B}','owner','South confidential fictional note');
    """)
    checks={}
    def add(name,ok,detail):
        checks[name]={"pass":bool(ok),"detail":detail}
    # Same authorized pantry, same values except synthetic primary key.
    # Current actor cannot read the hidden pantry. A collision vs an unused ID
    # must not be distinguishable by permitting arbitrary primary-key writes.
    probes=[
      ("inventory","vol",I(3),I(99),f"insert into inventory_items(id,pantry_id,name,quantity) values('{{id}}','{A}','Fictional stock',1);"),
      ("shift","coord_a",S(3),S(99),f"insert into shifts(id,pantry_id,title,starts_at,ends_at) values('{{id}}','{A}','Fictional shift',now()+interval '8 days',now()+interval '8 days 1 hour');"),
      ("handoff","vol",H(1),H(99),f"insert into handoff_notes(id,pantry_id,author_id,body) values('{{id}}','{A}','vol','Fictional note');"),
    ]
    for table,user,hidden,unused,query in probes:
        # RLS genuinely hides the original row, not just its columns.
        tab={"inventory":"inventory_items","shift":"shifts","handoff":"handoff_notes"}[table]
        assert pg.valactor(db,user,f"select count(*) from {tab} where id='{hidden}';")=="0"
        outcomes=[result(rollback_actor(db,user,query.format(id=i))) for i in (hidden,unused)]
        add(f"{table}_cannot_probe_hidden_primary_key",outcomes==["42501","42501"],{"known_hidden":outcomes[0],"unused":outcomes[1]})

    forged=[
      ("inventory","vol",f"insert into inventory_items(pantry_id,name,quantity,updated_at) values('{A}','Fictional stock',1,'2040-01-01');"),
      ("shift","coord_a",f"insert into shifts(pantry_id,title,starts_at,ends_at,created_at) values('{A}','Fictional shift',now()+interval '8 days',now()+interval '8 days 1 hour','2040-01-01');"),
      ("handoff","vol",f"insert into handoff_notes(pantry_id,author_id,body,created_at) values('{A}','vol','Fictional note','2040-01-01');"),
      ("household","vol",f"insert into household_requests(pantry_id,household_label,created_at) values('{A}','Fictional request','2040-01-01');"),
    ]
    for table,user,query in forged:
        observed=result(rollback_actor(db,user,query))
        add(f"{table}_cannot_supply_system_timestamp",observed=="42501",observed)
    # Legitimate shapes are precisely the fields the existing CloudStore writes.
    for name,user,query in [
      ("inventory","vol",f"insert into inventory_items(pantry_id,name,category,quantity,unit,expires_on) values('{A}','Fictional stock','Other',2,'cans',current_date+2) returning (id is not null and updated_at between now()-interval '1 second' and now()+interval '1 second')::int;"),
      ("shift","coord_a",f"insert into shifts(pantry_id,title,role_needed,capacity,starts_at,ends_at) values('{A}','Fictional shift','Packing',2,now()+interval '8 days',now()+interval '8 days 1 hour') returning (id is not null and created_at between now()-interval '1 second' and now()+interval '1 second')::int;"),
      ("handoff","vol",f"insert into handoff_notes(pantry_id,author_id,body,priority) values('{A}','vol','Fictional note','urgent') returning (id is not null and author_name='Min' and created_at between now()-interval '1 second' and now()+interval '1 second')::int;"),
      ("household","vol",f"insert into household_requests(pantry_id,household_label,household_size,needs,dietary) values('{A}','Fictional request',2,'Cans','') returning (id is not null and status='pending' and created_at between now()-interval '1 second' and now()+interval '1 second')::int;"),
    ]:
        conn=rollback_actor(db,user,query)
        add(f"{name}_normal_client_insert_and_server_defaults",conn.returncode==0 and conn.stdout.strip()=="1",{"status":result(conn),"defaults":conn.stdout.strip()})
    for name,user,query in [
      ("volunteer_shift","vol",f"insert into shifts(pantry_id,title,starts_at,ends_at) values('{A}','No',now(),now()+interval '1 hour');"),
      ("outsider_inventory","outsider",f"insert into inventory_items(pantry_id,name) values('{A}','No');"),
      ("wrong_handoff_author","vol",f"insert into handoff_notes(pantry_id,author_id,body) values('{A}','owner','No');"),
      ("anonymous_handoff",None,f"insert into handoff_notes(pantry_id,body) values('{A}','No');"),
    ]:
        observed=result(rollback_actor(db,user,query))
        add(f"{name}_still_denied",observed=="42501",observed)

    out=Path(os.environ["PANTRY_ACL_RESULT"])
    out.write_text(json.dumps(checks,indent=2)+"\n")
    for k,v in checks.items():
        print("PASS" if v["pass"] else "FAIL",k,v["detail"],flush=True)
    n=sum(v["pass"] for v in checks.values())
    print(f"{n}/{len(checks)}",flush=True)
    if os.environ.get("PANTRY_REQUIRE_ACL_PASS")=="yes":
        assert n==len(checks)
if __name__=="__main__":main()
