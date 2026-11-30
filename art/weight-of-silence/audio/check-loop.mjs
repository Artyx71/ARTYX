import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { openBrowser } from "../../../scripts/browser.mjs";
const browser=await openBrowser();
try {
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:43826/review/WS-11/smoke.html');
 await page.click('#start');
 await page.waitForFunction(()=>window.ready);
 await page.click('#desktop');
 await page.evaluate(()=>{mix.selectMusic(1);mix.seekMusic(mix.getMusicSnapshot().duration-.6);});
 const before=await page.evaluate(()=>mix.getMusicSnapshot());
 await page.waitForTimeout(1400);
 const after=await page.evaluate(()=>mix.getMusicSnapshot());
 assert(after.position>=.5&&after.position<2);
 assert(after.playing);
 await page.evaluate(()=>mix.dispose());
 await writeFile('review/WS-11/loop-position.json',JSON.stringify({browser:browser.version(),before,after,passed:true},null,2)+'\n');
 console.log('PASS: после перекрытия края позиция совпадает с текущим голосом петли.');
} finally { await browser.close(); }
