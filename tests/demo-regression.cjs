/* eslint-disable @typescript-eslint/no-require-imports -- compiled CommonJS test target */
const {test} = require("node:test");
const assert = require("node:assert/strict");
const path=require("node:path");
const {DemoStore}=require(path.resolve(process.env.PANTRY_TEST_BUILD,"demo-store.js"));
const {stockAttention}=require(path.resolve(process.env.PANTRY_TEST_BUILD,"metrics.js"));
function fakeStorage(blocked=false){
  const data=new Map();global.window={localStorage:{getItem(k){if(blocked)throw Error("blocked");return data.get(k)??null},setItem(k,v){if(blocked)throw Error("blocked");data.set(k,v)}}};
  return data;
}
test("blocked localStorage still keeps the entire demo session in memory",async()=>{
  fakeStorage(true);const d=new DemoStore();
  const p=await d.createPantry("Test pantry","","You");
  await d.addItem(p.id,{name:"Test cans",category:"Other",quantity:5,unit:"cans",expires_on:null});
  const s=await d.load(p.id);assert.equal(s.inventory[0].quantity,5);
  await d.adjustItem(p.id,s.inventory[0].id,1);
  assert.equal((await d.load(p.id)).inventory[0].quantity,6);
});
test("demo rejects underflow and nonfinite counts, preserves values",async()=>{
  fakeStorage();const d=new DemoStore(),p=await d.loadSample();
  const i=(await d.load(p.id)).inventory[0];await assert.rejects(d.adjustItem(p.id,i.id,-1000000));
  await assert.rejects(d.adjustItem(p.id,i.id,NaN));assert.equal((await d.load(p.id)).inventory[0].quantity,i.quantity);
  await assert.rejects(d.addItem(p.id,{name:"Bad",category:"Other",quantity:Infinity,unit:"x",expires_on:null}));
});
test("demo shift claim is idempotent, cannot overlap or take ended shifts",async()=>{
  fakeStorage();const d=new DemoStore(),p=await d.createPantry("Scheduling","","You");
  const start=new Date(Date.now()+3600000),end=new Date(Date.now()+7200000);
  await d.addShift(p.id,{title:"A",role_needed:"Volunteer",starts_at:start.toISOString(),ends_at:end.toISOString(),capacity:1});
  await d.addShift(p.id,{title:"B",role_needed:"Volunteer",starts_at:start.toISOString(),ends_at:end.toISOString(),capacity:1});
  await d.addShift(p.id,{title:"Old",role_needed:"Volunteer",starts_at:new Date(0).toISOString(),ends_at:new Date(1000).toISOString(),capacity:1});
  const a=(await d.load(p.id)).shifts;
  await d.claimShift(p.id,a[0].id);await d.claimShift(p.id,a[0].id);
  await assert.rejects(d.claimShift(p.id,a[1].id));await assert.rejects(d.claimShift(p.id,a[2].id));
  assert.equal((await d.load(p.id)).shifts[0].signups.length,1);
});
test("household progress cannot skip or regress",async()=>{
  fakeStorage();const d=new DemoStore(),p=await d.loadSample();const r=(await d.load(p.id)).requests.find(x=>x.status==="pending");
  await assert.rejects(d.setRequestStatus(p.id,r.id,"picked_up"));
  await d.setRequestStatus(p.id,r.id,"packed");await d.setRequestStatus(p.id,r.id,"picked_up");
  await assert.rejects(d.setRequestStatus(p.id,r.id,"pending"));
});
test("use-first is positive unexpired stock, expired separate, zero excluded",()=>{
  const items=[{id:"a",quantity:1,expires_on:"2026-12-23"},{id:"b",quantity:0,expires_on:"2026-12-25"},{id:"c",quantity:3,expires_on:"2026-12-25"},{id:"d",quantity:4,expires_on:"2026-12-24"},{id:"e",quantity:2,expires_on:"2026-12-30"}];
  const q=stockAttention(items,new Date(2026,11,24,12,0));assert.deepEqual(q.useFirst.map(x=>x.id),["d","c"]);assert.deepEqual(q.review.map(x=>x.id),["a"]);
});
