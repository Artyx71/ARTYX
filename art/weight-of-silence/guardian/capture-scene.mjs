import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {openBrowser} from '../../../scripts/browser.mjs';
import {expeditionStart,expeditionViewportRate} from '../../../.cache/ws03-verify-64974de/src/widgets/ocean-experience/model/expedition.ts';
const [model,output,base='http://127.0.0.1:43824/']=process.argv.slice(2);
const buildId=(await readFile('.cache/ws03-verify-64974de/.next/BUILD_ID','utf8')).trim();
const bytes=await readFile(model);await mkdir(output,{recursive:true});
const browser=await openBrowser();const report={sceneSha:'64974de95da350b6553733e29a6dbf5b67c2f38b',buildId,model,modelSha256:createHash('sha256').update(bytes).digest('hex'),shots:[],errors:[],intercepted:0};
try{
 const context=await browser.newContext({deviceScaleFactor:1,serviceWorkers:'block'});
 await context.route(/\/guardian\.glb(?:\?.*)?$/,async route=>{report.intercepted++;await route.fulfill({status:200,contentType:'model/gltf-binary',body:bytes})});
 for(const [layout,width,height]of[['desktop',1280,720],['portrait',390,844]]){
  const page=await context.newPage();await page.setViewportSize({width,height});page.on('pageerror',e=>report.errors.push(e.message));page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
  const url=new URL(base);url.searchParams.set('time','4.7');url.hash='rift';
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded'});if(!response.ok()||!(await response.text()).includes(buildId))throw new Error('Production BUILD_ID не совпадает');
  await page.locator('main[data-boot="ready"]').waitFor({timeout:150000});await page.locator('canvas[data-pose="9.000e"]').waitFor({timeout:30000});await mkdir(`${output}/${layout}`,{recursive:true});
  for(const second of [45,77]){
   const position=expeditionStart+second*expeditionViewportRate;await page.evaluate(position=>scrollTo({top:position*document.querySelector('.chapter').offsetHeight,behavior:'instant'}),position);
   await page.waitForFunction(p=>Math.abs(parseFloat(document.querySelector('canvas')?.dataset.pose)-p)<.02,position);await page.waitForTimeout(300);
   const path=`${output}/${layout}/${second}.png`;await page.screenshot({path,scale:'css'});report.shots.push({layout,width,height,second,path,pose:await page.locator('canvas').getAttribute('data-pose')});
  }
  await page.close();console.log(layout,'готово');
 }
 if(report.errors.length)throw new Error(report.errors.join('\n'));if(!report.intercepted)throw new Error('Модель не перехвачена');
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2)+'\n');await browser.close()}
console.log(report);
