import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils, ShaderMaterial } from "three";

// Стекло остаётся в системе координат рубки. Контакты поверх него доступны клавиатуре.
export function Scope({ time, position, reduced }: {
	time: { value:number }; position:number; reduced:boolean;
}) {
	const material = useRef<ShaderMaterial>(null);
	useFrame(() => {
		const u = material.current?.uniforms;
		if (!u) return;
		u.time.value = reduced ? 0 : time.value;
		u.approach.value = MathUtils.smoothstep(position, 6.72, 7.64);
	});
	return <mesh position={[-.87,1.35,-2.606]} name="Bridge phosphor">
		<planeGeometry args={[1.448,.808]}/>
		<shaderMaterial ref={material} uniforms={{ time: { value: 0 }, approach: { value: 0 } }} transparent depthWrite={false}
			vertexShader={`varying vec2 p;
				void main(){
					p=uv*2.-1.;
					gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
				}`}
			fragmentShader={`
				uniform float time, approach;
				varying vec2 p;
				float line(float v,float width){
					return 1.-smoothstep(width,width+max(.002,fwidth(v)),abs(v));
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
					float sonar=range*((rings+.44*axes)*.47+.52*exp(-angle*3.6)+.45*exp(-angle*42.));
					float echo=length(scope-vec2(.26,.22));

					sonar+=(exp(-echo*48.)+exp(-length(scope+vec2(.12,.25))*54.))*(.62+exp(-angle));
					float ticks=smoothstep(.87,.99,cos(atan(scope.y,scope.x)*32.));
					sonar+=.42*ticks*line(radius-.492,.025);
					float sweep=exp(-abs(fract(.11*t)-.5-.5*q.y)*24.)*.036;
					float glass=exp(-pow(abs(q.y-.68+.18*q.x)*3.,2.))*(.04+.07*smoothstep(-1.,1.,q.x));
					float lines=.93+.07*sin(p.y*207.)*(1.-smoothstep(.01,.025,fwidth(p.y)));
					float phosphor=(.052+.060*(1.-dot(p,p)*.5)+sonar*.89+sweep)*lines;
					vec3 rgb=vec3(.039,.042,.037)+vec3(.47,.80,.89)*glass;
					rgb+=vec3(1.,.51,.115)*phosphor*approach;
					gl_FragColor=vec4(rgb,edge*.96);
				}`}/>
	</mesh>;
}
