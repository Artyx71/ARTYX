import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils, type ShaderMaterial, type Vector2 } from "three";

// Стекло остаётся в системе координат рубки. Контакты поверх него доступны клавиатуре.
export function Scope({ time, position, reduced, control, active }: {
	time: { value:number }; position:number; reduced:boolean; control:Vector2; active:boolean;
}) {
	const uniforms = useMemo(() => ({ time: { value: 0 }, control: { value: control } }), [control]);
	const material = useRef<ShaderMaterial>(null);
	const powered = useRef(false);
	const ignition = useRef(0);
	const lastOpacity = useRef(-1);
	useEffect(() => {
		const press = (event: MouseEvent) => {
			if (!powered.current || !(event.target instanceof Element) || !event.target.closest(".crt a, .crt button")) return;
			control.y = reduced ? 0 : 1;
			window.dispatchEvent(new Event("artyx:scope-key"));
		};
		document.addEventListener("click", press, true);
		return () => {
			document.removeEventListener("click", press, true);
			document.documentElement.style.removeProperty("--crt-ready");
		};
	}, [control, reduced]);
	useFrame((_, delta) => {
		if (!active || position < 6.78) {
			powered.current = false;
			control.set(0,0);
		} else if (!document.hidden) {
			if (position >= 6.95 && !powered.current) {
				powered.current = true;
				ignition.current = time.value;
				window.dispatchEvent(new Event("artyx:scope"));
			}
			if (powered.current) control.x = reduced ? 1 : Math.min(1,control.x+Math.min(delta,.07)/.85);
			control.y = Math.max(0, control.y - delta * 4.8);
		}
		// Первый широкий отклик возникает через 4,6 с независимо от длительности предыдущих глав.
		if (material.current) material.current.uniforms.time.value = reduced || !powered.current ? 0 : time.value-ignition.current;
		const opacity = MathUtils.smoothstep(control.x,.58,1);
		if (opacity !== lastOpacity.current) {
			lastOpacity.current = opacity;
			document.documentElement.style.setProperty("--crt-ready",opacity.toFixed(3));
		}
	});
	return <mesh position={[-.87,1.35,-2.606]} name="Bridge phosphor">
		<planeGeometry args={[1.448,.808,24,14]}/>
		<shaderMaterial ref={material} uniforms={uniforms} transparent depthWrite={false}
			vertexShader={`varying vec2 p;
				varying vec3 eye;
				void main(){
					p=uv*2.-1.;
					vec3 glass=position;
					glass.xy*=1.-vec2(.05,.04)*pow(abs(p.yx),vec2(8.));
					glass.z+=.041*((1.-p.x*p.x)*(1.-p.y*p.y)-1.);
					eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-glass;
					gl_Position=projectionMatrix*modelViewMatrix*vec4(glass,1.);
				}`}
			fragmentShader={`
				uniform float time;
				uniform vec2 control;
				varying vec2 p;
				varying vec3 eye;
				float line(float v,float width){
					return 1.-smoothstep(width,width+max(.002,fwidth(v)),abs(v));
				}
				float dust(vec2 uv) {
					vec3 n=fract(uv.xyx*vec3(.1031,.1030,.0973));
					n+=dot(n,n.yzx+33.33);
					return fract((n.x+n.y)*n.z);
				}
				void main(){
					vec2 q=p*(1.+dot(p,p)*.025);
					float edge=1.-smoothstep(.95,1.,max(abs(q.x),abs(q.y)));
					float t=time;
					vec2 scope=(q-vec2(.677,.055))*vec2(1.96,1.12);
					float radius=length(scope);
					float angle=mod(atan(scope.y,scope.x)+t*1.03+6.28318,6.28318);
					float range=1.-smoothstep(.54,.55,radius);
					float rings=line(radius-.52,.003)+line(radius-.34,.002)+line(radius-.17,.002);
					float axes=line(scope.x,.001)+line(scope.y,.001);
					float wake=exp(-angle*1.22);
					float sonar=range*((rings+.44*axes)*.47+.3*wake+.3*exp(-angle*3.6)+.45*exp(-angle*42.));
					float echo=length(scope-vec2(.26,.22));
					sonar+=(exp(-echo*48.)+exp(-length(scope+vec2(.12,.25))*54.))*(.62+wake);
					float ticks=smoothstep(.87,.99,cos(atan(scope.y,scope.x)*32.));
					sonar+=.42*ticks*line(radius-.492,.025);

					// Один раз за три оборота край развёртки подхватывает протяжённую цель.
					float pass=mod(t*1.03,18.84956);
					vec2 target=scope-vec2((pass-4.9)*.104,.48);
					float arc=length(vec2(target.x*1.54,(target.y+.68*target.x*target.x)*6.8));
					sonar+=range*(1.-smoothstep(.31,.43,arc))*(.8+.2*sin(scope.x*91.))*wake;
					float sweep=exp(-abs(fract(.11*t)-.5-.5*q.y)*24.)*.036;
					float lines=.93+.07*sin(p.y*207.)*(1.-smoothstep(.01,.025,fwidth(p.y)));
					float phosphor=(.052+.060*(1.-dot(p,p)*.5)+sonar*.89+sweep)*lines;
					float power=control.x;
					float height=smoothstep(.19,.83,power);
					float beam=smoothstep(.0,.13,power)*(1.-smoothstep(.15,.55,power));
					float raster=1.-smoothstep(.008,.04,abs(q.y)-height);
					float flash=beam*(.9*line(q.y,.008)+.28*exp(-abs(q.y)*22.));
					float pulse=sin(control.y*3.14159)*.045;

					// Отражение окна и следы протирания меняют яркость при движении камеры.
					vec3 view=normalize(eye);
					vec3 n=normalize(vec3(p*vec2(.125,.22),1.));
					vec2 reflected=reflect(-view,n).xy;
					float strip=reflected.y-.21-.29*reflected.x;
					float glass=exp(-pow(abs(strip)*8.,2.))*(.052+.061*smoothstep(-1.,1.,q.x));
					glass*=.54+.46*smoothstep(.04,.18,abs(sin(14.*reflected.x)));
					float grit=dust(floor(p*vec2(211.,121.)));
					float scratch=line(length(q*vec2(1.,.58)-vec2(.04,-1.69))-2.11,.0005);
					glass+=(.02*scratch*grit+.033*smoothstep(.97,1.,grit))*(.45+.55*edge);
					glass+=.26*pow(max(0.,1.-dot(view,n)),2.);
					vec3 rgb=vec3(.021,.028,.029)+vec3(.47,.80,.89)*glass;
					rgb+=vec3(1.,.51,.115)*(flash+raster*(phosphor+pulse)*smoothstep(.17,.72,power));
					gl_FragColor=vec4(rgb,edge*.975);
				}`}/>
	</mesh>;
}
