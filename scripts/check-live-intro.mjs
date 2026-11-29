// Checks the actual running production demo, including hydration and live playback.
// Requires the workspace's @playwright/test; run after starting port 5174.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chaptersFor,eventsFor} from '../src/components/narrative.mjs';
const browser=await chromium.launch({headless:true});
try{
 await Promise.all([1440,390].map(async width=>{
  const EVENTS=eventsFor(width<=700);
  const chapters=chaptersFor(JSON.parse(fs.readFileSync('tests/fixtures.json')).default,width<=700);
  const intro=chapters[0],dockAt=intro.delay+EVENTS.dock-intro.storyAt,frameDone=intro.delay+EVENTS.frameDone-intro.storyAt;
  const page=await browser.newPage({viewport:{width,height:1100}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const response=page.waitForResponse(r=>r.url().endsWith('/api/simulate'));
  await page.goto('http://127.0.0.1:5174/');
  assert.equal(await page.locator('[data-intro-paragraph=first]').count(),1,'current intro flow must be served');
  assert.equal(await page.locator('.token-disclosure').count(),0);
  const samples=await page.evaluate(end=>new Promise((resolve,reject)=>{
   const rows=[],started=performance.now();
   const sample=()=>{
    const presentation=document.querySelector('[data-playhead]'),time=Number(presentation.dataset.playhead);
    const words=[...document.querySelectorAll('[data-intro-paragraph=first] .narrator-word')];
    if(words.length)rows.push({time,y:words[0].getBoundingClientRect().top,count:words.length,visible:words.filter(w=>w.dataset.state!=='pending').length});
    // Include the browser entrance and the original hold before the next chapter.
    if(time>=end)return resolve(rows);
    if(performance.now()-started>45000)return reject(new Error('Live playback did not advance'));
    requestAnimationFrame(sample);
   };sample();
   }),intro.end-50);
  const generating=samples.filter(s=>s.visible>0&&s.time<dockAt);
  assert.ok(generating.some(s=>s.visible===s.count),'intro finishes before rising');
  assert.ok(generating.every(s=>Math.abs(s.y-generating[0].y)<=1),'intro stays still while generating');
  assert.ok(samples.at(-1).y<generating[0].y-8,'intro rises');
  assert.ok(samples.some(s=>s.time>=frameDone&&s.visible===s.count),'intro holds above browser');
  assert.equal((await response).status(),200);assert.deepEqual(errors,[]);
  await page.screenshot({path:`/tmp/live-stationary-intro-${width}.png`,fullPage:true});
  console.log(`${width}px: ${samples.length} live frames; one generated paragraph and one rise; current markup, no disclosure, API and hydration passed`);
  await page.close();
 }));
}finally{await browser.close();}
