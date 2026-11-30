import {readFile,mkdir,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{openBrowser}from'../../../scripts/browser.mjs';
const folder='review/WS-03/guardian/sculpt-r3';const model=`${folder}/guardian-lod0.glb`;const bytes=await readFile(model);const buildId=(await readFile('.cache/ws03-verify-64974de/.next/BUILD_ID','utf8')).trim();
const report={sceneSha:'64974de95da350b6553733e29a6dbf5b67c2f38b',buildId,model,sha256:createHash('sha256').update(bytes).digest('hex'),shots:[],errors:[],intercepted:0};const browser=await openBrowser();
try{
 const context=await browser.newContext({deviceScaleFactor:1,serviceWorkers:'block'});
 await context.route(/\/guardian\.glb(?:\?.*)?$/,async route=>{report.intercepted++;await route.fulfill({status:200,contentType:'model/gltf-binary',body:bytes})});
 for(const[layout,width,height]of[['desktop',1280,720],['portrait',390,844]]){
  const page=await context.newPage();await page.setViewportSize({width,height});page.on('pageerror',e=>report.errors.push(e.message));page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
  await page.addInitScript(()=>{
   const events=window.__THREE_DEVTOOLS__=new EventTarget();window.variant='production';
   events.addEventListener('observe',({detail:renderer})=>{
    if(!renderer.isWebGLRenderer)return;const render=renderer.render;let original,unlit,applied;
    renderer.render=function(scene,camera){
     if(!this.getRenderTarget()&&camera.layers.mask===1&&this.domElement.dataset.sceneReady){
      const mesh=scene.getObjectByName('Guardian_LOD0');
      if(mesh&&applied!==window.variant){
       if(!original){original=mesh.material;unlit=scene.getObjectByName('Expedition monolith mark').material.clone();unlit.color.setHex(0xffffff);unlit.toneMapped=false;unlit.opacity=1;unlit.transparent=false;unlit.depthWrite=true;unlit.fog=false;unlit.map=original.map;unlit.needsUpdate=true}
       mesh.material=window.variant==='albedo-only'?unlit:original;applied=window.variant;window.applied=applied;
      }
     }
     return render.call(this,scene,camera);
    };
   });
  });
  const response=await page.goto('http://127.0.0.1:43824/?time=4.7#rift',{waitUntil:'domcontentloaded'});assert.ok(response.ok());assert.ok((await response.text()).includes(buildId));await page.locator('main[data-boot="ready"]').waitFor({timeout:150000});await page.locator('canvas[data-pose="9.000e"]').waitFor({timeout:30000});await mkdir(`${folder}/production/${layout}`,{recursive:true});
  for(const second of[45,77]){
   const position=9+.17*second;await page.evaluate(p=>scrollTo({top:p*document.querySelector('.chapter').offsetHeight,behavior:'instant'}),position);await page.waitForFunction(p=>Math.abs(parseFloat(document.querySelector('canvas')?.dataset.pose)-p)<.02,position);
   for(const mode of['production','albedo-only']){
    await page.evaluate(m=>window.variant=m,mode);await page.waitForFunction(m=>window.applied===m,mode);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const path=`${folder}/production/${layout}/${second}-${mode}.png`;await page.screenshot({path,scale:'css'});report.shots.push({layout,width,height,second,mode,path});
   }
  }
  await page.close();console.log(layout,'готово');
 }
 assert.deepEqual(report.errors,[]);assert.equal(report.intercepted,2);
}finally{await writeFile(`${folder}/capture-report.json`,JSON.stringify(report,null,2)+'\n');await browser.close()}
console.log(report);
