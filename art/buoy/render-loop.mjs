import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { openBrowser } from "../../scripts/browser.mjs";

const root = fileURLToPath(new URL("../../",import.meta.url));
const tmp = await mkdtemp(join(tmpdir(),"artyx-buoy-loop-"));
const stills = process.env.BUOY_CAPTURE_STILLS_DIR;
const modelRoot = process.env.BUOY_CAPTURE_MODEL_DIR ? resolve(process.env.BUOY_CAPTURE_MODEL_DIR) : join(root,"public/models");
const output = stills ? resolve(stills) : resolve(root,"public/intro");
const port = Number(process.env.BUOY_CAPTURE_PORT || 4193);
const origin = "http://127.0.0.1:"+port;
const frames = 282, fade = 10, fps = 24, start = .45;
const require=createRequire(import.meta.url);
let server,browser;

try {
	await mkdir(output,{recursive:true});
	await symlink(join(root,"node_modules"),join(tmp,"node_modules"),"dir");
	const loader=join(tmp,"typescript.cjs"),entry=join(tmp,"main.js");
	await writeFile(loader,`const ts=require("typescript");module.exports=function(s){return ts.transpile(s,{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},this.resourcePath);};`);
	await writeFile(entry,`import React from "react";import {createRoot} from "react-dom/client";import Scene from ${JSON.stringify(join(root,"art/buoy/LoopScene.tsx"))};createRoot(document.getElementById("root")).render(React.createElement(Scene));`);
	const webpack=require("next/dist/compiled/webpack/webpack").webpack;
	const compiler=webpack({context:tmp,mode:"development",entry,devtool:false,output:{path:tmp,filename:"loop.js"},
		resolve:{extensions:[".tsx",".ts",".js",".mjs"]},module:{rules:[{test:/\.tsx?$/,use:loader}]},
		plugins:[new webpack.DefinePlugin({"process.env.NEXT_PUBLIC_BASE_PATH":JSON.stringify(""),"process.env.NEXT_PUBLIC_SCENE_TEST":JSON.stringify("")})]});
	await new Promise((done,fail)=>compiler.run((e,stats)=>e||stats.hasErrors()?fail(e||Error(stats.toString({all:false,errors:true}))):done()));
	await new Promise(done=>compiler.close(done));
	const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"></head><body style="margin:0"><div id="root"></div><script src="/loop.js"></script></body></html>';
	server=createServer(async(req,res)=>{
		const url=new URL(req.url,origin);
		try {
			if(url.pathname==="/"){res.setHeader("content-type","text/html; charset=utf-8");res.end(html);return;}
			if(url.pathname==="/loop.js"){res.setHeader("content-type","text/javascript");res.end(await readFile(join(tmp,"loop.js")));return;}
			if(!/^\/(models|textures)\/[\w.-]+$/.test(url.pathname)){res.writeHead(404).end();return;}
			res.end(await readFile(url.pathname.startsWith("/models/") ? join(modelRoot,url.pathname.slice(8)) : join(root,"public",url.pathname)));
		}catch{res.writeHead(404).end();}
	});
	await new Promise((done,fail)=>{server.on("error",fail);server.listen(port,"127.0.0.1",done);});
	browser=await openBrowser();
	for(const [name,width,height] of [["wide",960,540],["tall",432,936]]) {
		const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("console", message => {
			if (message.type() === "error") errors.push(message.text());
		});
		page.on("response", response => {
			if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
		});
		console.log("Начало захвата",name);
		await page.goto(origin,{timeout:120000});
		await page.waitForFunction(()=>Boolean(window.takeBuoyFrame),{},{timeout:90000});
		if (stills) {
			const frameNumbers = [0, 48, name === "wide" ? 112 : 108];
			for (const frame of frameNumbers) {
				const phase = start + frame / fps;
				const data = await page.evaluate(time => window.takeBuoyFrame(time), phase);
				const file = `${name}-${String(frame).padStart(3, "0")}.jpg`;
				await writeFile(join(output, file), Buffer.from(data.slice(data.indexOf(",") + 1), "base64"));
				console.log(file, width, height, phase);
			}
			if (errors.length) throw Error(errors.join("\n"));
			await page.close();
			continue;
		}
		const path=join(output,"buoy-"+name+".mp4");
		const filter=`[0:v]split=2[a][b];[a]trim=end_frame=${frames},setpts=PTS-STARTPTS[main];[b]trim=start_frame=${frames},setpts=PTS-STARTPTS[tail];[main][tail]xfade=transition=fade:duration=${fade/fps}:offset=${(frames-fade)/fps},scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=range=limited:colorspace=bt709:color_primaries=bt709:color_trc=bt709[v]`;
		const encoder=spawn("ffmpeg",["-hide_banner","-loglevel","error","-y","-threads","2","-filter_complex_threads","1","-f","image2pipe","-framerate",String(fps),"-vcodec","mjpeg","-i","-","-filter_complex",filter,"-map","[v]","-frames:v",String(frames),"-c:v","libx264","-profile:v","main","-level:v","3.1","-preset","fast","-crf","24","-maxrate","860k","-bufsize","1200k","-g","48","-threads","3","-pix_fmt","yuv420p","-color_range","tv","-movflags","+faststart",path],{stdio:["pipe","ignore","inherit"]});
		const closed=once(encoder,"close");
		try {
			for(let i=0;i<frames+fade;i++){
				const phase=start+(i<frames?i:i-frames-fade)/fps;
				const img=await page.evaluate(t=>window.takeBuoyFrame(t),phase);
				if(i%96===0)console.log(name,i);
				const bytes=Buffer.from(img.slice(img.indexOf(",")+1),"base64");
				if(!encoder.stdin.write(bytes))await once(encoder.stdin,"drain");
			}
		} finally { encoder.stdin.end(); }
		const [status]=await closed;
		if(status!==0)throw Error("Ошибка кодирования "+name);
		if(errors.length)throw Error(errors.join("\n"));
		await page.close();
		console.log("Записан",path);
	}
} finally {
	await browser?.close();
	server?.close();
	await rm(tmp,{recursive:true,force:true});
}
