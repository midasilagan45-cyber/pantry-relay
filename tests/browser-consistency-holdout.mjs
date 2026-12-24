/* Additional local-only holdout: original UI forms and cross-pantry/tab isolation. */
import assert from "node:assert/strict";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {chromium}=require(path.resolve(process.env.PLAYWRIGHT_MODULE));
const url=process.env.PANTRY_SMOKE_URL;assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"]});
const results=[];
const ctx=await browser.newContext();
await ctx.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
const wait=(p,name)=>p.getByRole("heading",{name}).waitFor({timeout:4000});
const inventory=async(p)=>p.getByRole("navigation",{name:"Sections"}).getByRole("button",{name:/Inventory/}).click();
const row=(p,name)=>p.getByRole("row").filter({hasText:name});
const errors=[];
try{
 const a=await ctx.newPage();a.on("pageerror",e=>errors.push(e.message));
 await a.goto(url+"/app?demo=1");await wait(a,"Riverside Community Pantry");
 await a.getByRole("button",{name:"My pantries",exact:true}).click();await wait(a,"Your pantries");
 await a.locator('input[name="name"]').fill("Fictional holdout pantry");
 await a.locator('input[name="city"]').fill("Example City");
 await a.getByRole("button",{name:"Create pantry",exact:true}).click();await wait(a,"Fictional holdout pantry");
 const ownId=await a.getByLabel("Switch pantry").inputValue();assert.notEqual(ownId,"demo-sample");
 await inventory(a);await a.getByText("No items here",{exact:true}).waitFor();
 await a.getByRole("button",{name:"+ Log donation",exact:true}).click();
 await a.locator('input[name="name"]').fill("Fictional boxed oats");
 await a.locator('input[name="quantity"]').fill("6");await a.locator('input[name="unit"]').fill("boxes");
 await a.getByRole("button",{name:"Log donation",exact:true}).click();
 await row(a,"Fictional boxed oats").getByText("6 boxes",{exact:true}).waitFor();
 results.push("actual sample-to-create flow; new pantry starts empty");
 const b=await ctx.newPage();b.on("pageerror",e=>errors.push(e.message));
 await b.goto(url+"/app?demo=1");await wait(b,"Riverside Community Pantry");await inventory(b);
 assert.equal(await row(b,"Fictional boxed oats").count(),0);
 await Promise.all([
   row(a,"Fictional boxed oats").getByRole("button",{name:"Increase Fictional boxed oats"}).click(),
   row(b,"Whole milk").getByRole("button",{name:"Increase Whole milk"}).click()
 ]);
 await row(a,"Fictional boxed oats").getByText("7 boxes",{exact:true}).waitFor({timeout:4000});
 await row(b,"Whole milk").getByText("17 cartons",{exact:true}).waitFor({timeout:4000});
 await a.reload();await wait(a,"Fictional holdout pantry");await inventory(a);
 await row(a,"Fictional boxed oats").getByText("7 boxes",{exact:true}).waitFor();
 await b.reload();await wait(b,"Riverside Community Pantry");await inventory(b);await row(b,"Whole milk").getByText("17 cartons",{exact:true}).waitFor();
 results.push("simultaneous changes in different pantries both survive reload; no cross-pantry row mix");
 await a.getByRole("navigation",{name:"Sections"}).getByRole("button",{name:/Households/}).click();
 await a.getByRole("button",{name:"+ New request"}).click();
 await a.locator('input[name="label"]').fill("Household #LOCAL-7");
 await a.locator('input[name="needs"]').fill("Fictional breakfast box");
 await a.getByRole("button",{name:"Add request",exact:true}).click();
 await a.getByText("Household #LOCAL-7",{exact:true}).waitFor();
 await b.getByLabel("Switch pantry").selectOption(ownId);await wait(b,"Fictional holdout pantry");
 await b.getByRole("navigation",{name:"Sections"}).getByRole("button",{name:/Households/}).click();
 await b.getByText("Household #LOCAL-7",{exact:true}).waitFor();
 await b.getByRole("button",{name:/Mark packed/}).click();
 await a.getByRole("button",{name:/Mark picked up/}).waitFor({timeout:4000});
 results.push("actual household status advances across tabs with current selection");
 assert.deepEqual(errors,[]);results.push("no unexpected browser page errors");
}finally{await ctx.close();await browser.close()}
console.log(JSON.stringify({passed:results.length,results},null,2));
