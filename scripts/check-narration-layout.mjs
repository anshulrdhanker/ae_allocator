// Run after render-qa.mjs; requires the workspace's @playwright/test.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {chaptersFor,narrationFor,eventsFor,PHONE_RISE_MS,INTRO_DOCK_MS} from '../src/components/narrative.mjs';
import {narrationTokens} from '../src/components/intro.mjs';
const data=JSON.parse(await fs.readFile('tests/fixtures.json','utf8')).default;
const server=http.createServer(async(req,res)=>{const name=req.url==='/'?'index.html':'qa.js';res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'text/html');res.end(await fs.readFile(`/tmp/living-document-qa/${name}`));});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch(),page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<=1,`${label}: ${a} vs ${b}`);
const seek=async time=>{await page.getByRole('spinbutton',{name:'Time (ms)'}).fill(String(Math.round(time)),{force:true});await page.waitForFunction(t=>Number(document.querySelector('[data-playhead]').dataset.playhead)===t,Math.round(time));};
const geometry=()=>page.evaluate(()=>{
 const box=n=>{if(!n)return null;const r=n.getBoundingClientRect();return {x:r.x,y:r.y,height:r.height,width:r.width,bottom:r.bottom};};
 return {first:box(document.querySelector('[data-intro-paragraph=first]')),overlay:box(document.querySelector('.intro-selection'))};
});
try{
 for(const width of [1440,768,390,320]){
  const chapters=chaptersFor(data,width<=700),EVENTS=eventsFor(width<=700);
  await page.setViewportSize({width,height:1100});await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.addStyleTag({content:'.qa-toolbar{position:fixed!important;bottom:0;opacity:0!important;pointer-events:none}'});
  await page.evaluate(()=>document.fonts.ready);await seek(0);const original=await geometry();
  const intro=chapters[0],dock=intro.delay+EVENTS.dock-intro.storyAt;
  const line=narrationFor({chapter:intro.id},data);
  const tokens=narrationTokens(line.text,line.at,line.rate,line.focal);
  for(const token of tokens){
   await seek(token.start+1);const g=await geometry();
   near(g.first.y,original.first.y,'fixed paragraph during generation');
   if(token.candidates.length)assert.ok(g.overlay,'candidate overlay');
  }
  let y=original.first.y;
  const duration=width<=700?PHONE_RISE_MS:INTRO_DOCK_MS;
  for(const fraction of [0,.25,.5,.75,1]){
   await seek(dock+duration*fraction);const g=await geometry();
   assert.ok(g.first.y<=y+1,'single upward motion');y=g.first.y;
  }
  assert.ok(y<original.first.y-8);
  await seek(intro.end-1);near((await geometry()).first.y,y,'holds through browser entrance');
  await seek(intro.end);near(await page.locator('.narrator-previous').evaluate(n=>n.getBoundingClientRect().top),y,'continuous outgoing paragraph');
  assert.match(await page.locator('.narrator .sr-only').textContent(),/^We start with a single inbound lead/);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
