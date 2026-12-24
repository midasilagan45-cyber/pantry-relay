/* Independent production-browser holdout: real local assets, no AWS gateway. */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import {createRequire} from "node:module";

const require=createRequire(import.meta.url);
const {chromium}=require(path.resolve(process.env.PLAYWRIGHT_MODULE));
const url=process.env.PANTRY_SMOKE_URL;
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"]});
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const forbidden=[];
  await ctx.route("**/*",r=>{
    if (!r.request().url().startsWith(url+"/")) {forbidden.push(r.request().url());return r.abort();}
    return r.continue();
  });
  const p=await ctx.newPage();
  const errors=[],assets=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.url().endsWith(".woff2"))assets.push(r);});
  await p.goto(url);
  await p.locator("main").first().waitFor();
  const loaded=await p.evaluate(async()=>{
    const styles=getComputedStyle(document.documentElement);
    const families=["--font-geist-sans","--font-geist-mono"].map(key=>styles.getPropertyValue(key).trim().split(",")[0]);
    const loadedFaces=await Promise.all(families.map(f=>document.fonts.load("600 16px "+f)));
    await document.fonts.ready;
    return {families,counts:loadedFaces.map(a=>a.length),status:document.fonts.status};
  });
  assert.equal(loaded.status,"loaded");
  assert(loaded.counts.every(n=>n>0),JSON.stringify(loaded));
  const hashes=await Promise.all(assets.map(async r=>crypto.createHash("sha256").update(await r.body()).digest("hex")));
  assert(hashes.includes("2ffebe993e969069a9789d15164b7715d42491b5835516c5e3b935d5f81b05f1"));
  assert(hashes.includes("afaacc4c5fbba89d2ebf7a02dc4070208540874592a5504d57175782fe893101"));
  const license=await ctx.request.get(url+"/licenses/geist-OFL.txt");
  assert(license.ok());
  assert.equal(crypto.createHash("sha256").update(await license.body()).digest("hex"),"021caa749f89fecd7c2e40a50499de29e84d2bc19251659b47d499c2fbfffc17");
  await p.goto(url+"/app?demo=1");
  await p.getByRole("heading",{name:"Riverside Community Pantry"}).waitFor();
  assert.equal(forbidden.length,0,JSON.stringify(forbidden));
  assert.deepEqual(errors,[]);
  console.log("PASS actual mobile document loaded both local Geist fonts with exact source bytes");
  console.log("PASS publicly served original OFL license with exact source bytes");
  console.log("PASS local demo route, zero external resource requests and page errors");
} finally {
 await browser.close();
}
