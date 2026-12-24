/* eslint-disable @typescript-eslint/no-require-imports -- compiled local client target */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const {CloudStore}=require(path.resolve(process.env.PANTRY_TEST_BUILD,"cloud-store.js"));
const make=(id="person-a",response)=>{
 const calls=[];
 const client=()=>({
  auth:{getSession:async()=>({data:{session:{user:{id}}}})},
  rpc:async(name,args)=>{calls.push([name,args]);return {data:response,error:null};},
  from:()=>{throw Error("no independent table query expected");}
 });
 return {store:new CloudStore("person-a",client),calls};
};
const payload={pantry:{id:"pantry-a",name:"Fictional",city:"",join_code:"",is_demo:false},me:{user_id:"person-a",display_name:"Sample",role:"volunteer"},members:[],shifts:[],inventory:[{id:"i",name:"Fictional",category:"Other",quantity:"5",unit:"cans",expires_on:null}],requests:[],handoffs:[]};
test("cloud snapshot uses exactly one RPC and normalizes quantity",async()=>{
 const {store,calls}=make("person-a",payload);
 assert.equal((await store.load("pantry-a")).inventory[0].quantity,5);
 assert.deepEqual(calls,[["get_pantry_snapshot",{p_pantry:"pantry-a"}]]);
});
test("cloud client rejects mismatched identity before reads or writes",async()=>{
 const {store,calls}=make("person-other",payload);
 await assert.rejects(store.load("pantry-a"),/sign-in changed/);
 await assert.rejects(store.createPantry("Fictional","", "Volunteer"),/sign-in changed/);
 await assert.rejects(store.adjustItem("pantry-a","i",1),/sign-in changed/);
 assert.deepEqual(calls,[]);
});
test("cloud client refuses incomplete, cross-pantry and mismatched snapshots",async()=>{
 for(const response of [null,{...payload,pantry:{...payload.pantry,id:"pantry-other"}},{...payload,me:{...payload.me,user_id:"person-other"}},{...payload,requests:null}]){
  const {store}=make("person-a",response);await assert.rejects(store.load("pantry-a"));
 }
});
