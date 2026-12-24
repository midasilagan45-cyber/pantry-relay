/* Fixed local browser regression probes; all records fictional, no cloud. */
import assert from "node:assert/strict";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {chromium}=require(path.resolve(process.env.PLAYWRIGHT_MODULE));
const url=process.env.PANTRY_SMOKE_URL;assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"]});
const KEY="pantryrelay.demo.v1";
const results={};
async function check(name,fn,patch){
 const ctx=await browser.newContext({viewport:{width:1100,height:850}});
 await ctx.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
 if(patch)await ctx.addInitScript(patch);
 try{
  const p=await ctx.newPage();
  await p.goto(url+"/app?demo=1");
  await p.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor({timeout:3000});
  await fn(p,ctx);results[name]={pass:true};
 }catch(e){results[name]={pass:false,detail:String(e).slice(0,500)}}
 finally{await ctx.close()}
 console.log(name,results[name].pass?"PASS":"FAIL",results[name].detail||"");
}
async function seed(p,id="community-alpha",name="Fictional community alpha"){
 await p.evaluate(({key,id,name})=>{
  const db=JSON.parse(localStorage.getItem(key));
  const source=structuredClone(db.pantries["demo-sample"]);
  source.pantry={...source.pantry,id,name,is_demo:false,join_code:"EXAMPLE"};
  source.shifts=[];source.inventory=[];source.requests=[];source.handoffs=[];
  db.pantries[id]=source;localStorage.setItem(key,JSON.stringify(db));
 },{key:KEY,id,name});
}
const switchTo=async(p,id,name)=>{
 await p.getByLabel("Switch pantry").selectOption(id);
 await p.getByRole("heading",{name}).waitFor({timeout:3000});
};
const inventory=async p=>{await p.getByRole("navigation",{name:"Sections"}).getByRole("button",{name:/Inventory/}).click();await p.getByRole("row").filter({hasText:"Whole milk"}).waitFor({timeout:3000});};
const milk=p=>p.getByRole("row").filter({hasText:"Whole milk"});
try{
 await check("sample_can_reach_picker",async p=>{
  await p.getByRole("button",{name:"My pantries",exact:true}).click({timeout:1500});
  await p.getByRole("heading",{name:"Your pantries"}).waitFor({timeout:1500});
 });
 await check("reload_restores_authorized_selection",async p=>{
  await seed(p);await p.reload();
  await p.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor({timeout:3000});
  await switchTo(p,"community-alpha","Fictional community alpha");await p.reload();
  await p.getByRole("heading",{name:"Fictional community alpha"}).waitFor({timeout:2500});
 });
 await check("other_tab_create_updates_pantry_picker",async(p,ctx)=>{
  const q=await ctx.newPage();await q.goto(url+"/app?demo=1");await q.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();
  await seed(q,"community-remote","Fictional community remote");
  await p.locator('select[aria-label="Switch pantry"] option[value="community-remote"]').waitFor({state:"attached",timeout:2500});
 });
 await check("removed_pantry_does_not_leave_editable_stale_data",async(p,ctx)=>{
  await seed(p);await p.reload();await p.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();
  await switchTo(p,"community-alpha","Fictional community alpha");
  const q=await ctx.newPage();await q.goto(url+"/app?demo=1");
  await q.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();
  await q.evaluate(key=>{const d=JSON.parse(localStorage.getItem(key));delete d.pantries["community-alpha"];localStorage.setItem(key,JSON.stringify(d));},KEY);
  await p.getByRole("heading",{name:"Fictional community alpha"}).waitFor({state:"hidden",timeout:2500});
  assert.equal(await p.locator("fieldset").count(),0);
 });
 await check("same_origin_write_waits_for_transaction_lock",async(p,ctx)=>{
  const q=await ctx.newPage();await q.goto(url+"/app?demo=1");await q.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();
  await inventory(p);await inventory(q);
  assert.equal(await p.evaluate(()=>!!navigator.locks),true,"real available Web Locks");
  await p.evaluate(key=>{void navigator.locks.request(key,()=>new Promise(resolve=>{window.__release=resolve;window.__held=true;}));},KEY);
  await p.waitForFunction(()=>window.__held===true);
  try{
   await milk(q).getByRole("button",{name:"Increase Whole milk"}).click();
   await q.waitForTimeout(400);
   assert.match(await milk(q).innerText(),/16 cartons/,"write must not bypass active lock");
  }finally{await p.evaluate(()=>window.__release());}
  await milk(q).getByText("17 cartons",{exact:true}).waitFor({timeout:3000});
  await milk(p).getByText("17 cartons",{exact:true}).waitFor({timeout:3000});
  await Promise.all([milk(p).getByRole("button",{name:"Increase Whole milk"}).click(),milk(q).getByRole("button",{name:"Increase Whole milk"}).click()]);
  await milk(q).getByText("19 cartons",{exact:true}).waitFor({timeout:3000});
  await milk(p).getByText("19 cartons",{exact:true}).waitFor({timeout:3000});
  await q.reload();await q.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();await inventory(q);
  await milk(q).getByText("19 cartons",{exact:true}).waitFor({timeout:3000});
 });
 await check("blocked_session_storage_does_not_stall_boot",async p=>{
  assert.equal(await p.getByRole("heading",{name:"Riverside Community Pantry"}).count(),1);
 },()=>{
  const original=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k){if(this===sessionStorage)throw Error("blocked sessionStorage");return original.call(this,k)};
 });
 await check("blocked_local_storage_is_labeled_session_only",async p=>{
  await p.getByText("Demo · session only",{exact:true}).waitFor({timeout:1500});
  await inventory(p);await milk(p).getByRole("button",{name:"Increase Whole milk"}).click();
  await milk(p).getByText("17 cartons",{exact:true}).waitFor({timeout:3000});
 },()=>{
  const g=Storage.prototype.getItem,s=Storage.prototype.setItem;
  Storage.prototype.getItem=function(k){if(this===localStorage)throw Error("blocked localStorage");return g.call(this,k)};
  Storage.prototype.setItem=function(k,v){if(this===localStorage)throw Error("blocked localStorage");return s.call(this,k,v)};
 });
}finally{await browser.close()}
const passed=Object.values(results).filter(v=>v.pass).length;
console.log(JSON.stringify({passed,total:Object.keys(results).length,results},null,2));
if(process.env.PANTRY_EXPECT_PASS==="yes")assert.equal(passed,Object.keys(results).length);
