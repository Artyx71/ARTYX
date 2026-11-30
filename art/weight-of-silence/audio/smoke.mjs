import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { openBrowser } from "../../../scripts/browser.mjs";
const output = "review/WS-11";
const browser = await openBrowser();
const rows=[];
try {
 const page=await browser.newPage();
 const errors=[];const requests=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>requests.push(request.url()));
 await page.goto("http://127.0.0.1:43826/review/WS-11/smoke.html",{waitUntil:"networkidle"});
 assert.equal(await page.evaluate(()=>contexts.length),0);
 await page.click('#start');
 await page.waitForFunction(()=>window.ready,{timeout:60000});
 assert.equal(await page.evaluate(()=>contexts.length),1);
 await page.evaluate(()=>{
  window.capturePcm=true;window.parts=[];window.recorder=new MediaRecorder(captureDestination.stream,{mimeType:'audio/webm;codecs=opus'});
  recorder.ondataavailable=event=>parts.push(event.data);recorder.start(250);
 });
 async function sample(label,seconds,wait=1100){
  await page.evaluate(s=>mix.update(9+s*.17,false),seconds);
  await page.waitForTimeout(wait);
  const row=await page.evaluate(()=>({peak:level(),context:contexts[0].state,audioTime:contexts[0].currentTime,snapshot:mix.getMusicSnapshot()}));
  rows.push({label,seconds,...row});return row;
 }
 assert((await sample('спуск',15,1800)).peak>0);
 assert((await sample('Страж',60,1800)).peak>0);
 assert((await sample('Бездна',145,1500)).peak>0);
 await sample('неизвестный источник перед быстрым сдвигом',111,60);
 await sample('пересечение пространственного cue',113,60);
 assert.equal((await sample('тишина у ватерлинии',171,1400)).peak,0);
 assert((await sample('фортепиано',195,1500)).peak>0);
 assert((await sample('обратная прокрутка',60,1000)).peak>0);
 await page.click('#desktop');await page.waitForTimeout(1000);
 const start=await page.evaluate(()=>mix.getMusicSnapshot());
 assert(start.desktop);assert(start.playing);
 await page.click('#pause');await page.waitForTimeout(400);
 const paused=await page.evaluate(()=>mix.getMusicSnapshot());
 await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>mix.getMusicSnapshot().position),paused.position);
 assert.equal(await page.evaluate(()=>level()),0);
 await page.evaluate(()=>mix.seekMusic(12));
 assert.equal(await page.evaluate(()=>mix.getMusicSnapshot().position),12);
 await page.click('#play');await page.waitForTimeout(600);
 assert(await page.evaluate(()=>mix.getMusicSnapshot().position)>12);
 await page.evaluate(()=>mix.selectMusic(1));await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>mix.getMusicSnapshot().track),1);
 await page.click('#mute');await page.waitForTimeout(800);
 assert(await page.evaluate(()=>level())<1e-8);
 await page.evaluate(()=>mix.setMusicMuted(false));await page.waitForTimeout(600);
 assert(await page.evaluate(()=>level())>0);
 const context=await page.context().newCDPSession(page);
 await context.send('Page.setWebLifecycleState',{state:'frozen'});
 await context.send('Page.setWebLifecycleState',{state:'active'});
 await page.evaluate(()=>{mix.setDesktop(false);mix.update(0,false);});
 await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>mix.getMusicSnapshot().desktop),false);
 await page.evaluate(()=>{
  window.testHidden=true;
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.testHidden});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>contexts[0].state),'suspended');
 await page.evaluate(()=>{window.testHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
 await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>contexts[0].state),'running');
 // После подготовки новые проходы выполняются с отключённой сетью.
 await page.context().setOffline(true);
 await sample('офлайн-проход',195,400);
 await page.context().setOffline(false);
 const stop=await page.evaluate(async()=>{
  const stopped=new Promise(resolve=>{recorder.onstop=resolve;});recorder.stop();await stopped;
  const b=new Blob(parts,{type:recorder.mimeType});return Array.from(new Uint8Array(await b.arrayBuffer()));
 });
 await writeFile(output+'/runtime-sequence.webm',Buffer.from(stop));
 const pcm=await page.evaluate(()=>({sampleRate:contexts[0].sampleRate,chunks:pcmChunks}));
 await writeFile(output+'/runtime-pcm.json',JSON.stringify(pcm));
 await page.evaluate(()=>mix.dispose());await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>contexts[0].state),'closed');
 assert.deepEqual(errors,[]);
 await writeFile(output+'/runtime-smoke.json',JSON.stringify({browser:browser.version(),contexts:1,requests:requests.filter(url=>url.includes('/audio/')),rows,
  checks:{gesture:true,silence:true,reverse:true,desktop:true,pause:true,seek:true,next:true,mute:true,return:true,dispose:true,visibilityHandler:true,offlineAfterReady:true},errors},null,2)+'\n');
 console.log('PASS',rows.map(row=>({label:row.label,peak:row.peak})));
}finally{await browser.close();}
