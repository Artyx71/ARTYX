import { buoyAnchor } from "./pose";

const pulses = new WeakMap<{value:number}, {value:number}>();
export function lampPulse(clock: {value:number}) {
	let pulse=pulses.get(clock);
	if(!pulse){pulse={value:0};pulses.set(clock,pulse);}
	return pulse;
}

export const buoySky = `
float lanternView(){
 vec2 forward = normalize(-vec2(viewMatrix[0][2], viewMatrix[2][2]) + vec2(.00001));
 return smoothstep(.52,.93,-forward.x);
}
vec3 coldHarbour(vec3 daylight, vec3 dir) {
 float amount = lanternView();
 float bank=dot(daylight,vec3(.22,.61,.17));
 float clearing=pow(max(0.,dot(normalize(dir.xz+vec2(.00001)),normalize(vec2(-.91,-.41)))),8.);
 vec3 storm=vec3(.013,.038,.047)+vec3(.38,.50,.53)*pow(max(.01,bank),1.35);
 float horizon=exp(-max(0.,dir.y)*25.)*clearing;
 storm+=horizon*vec3(.53,.265,.11);
 return mix(daylight,storm,amount);
}`;

export const buoyGlint = `
vec2 beaconAnchor=vec2(${buoyAnchor.x},${buoyAnchor.z});
vec2 offset=beaconAnchor-world.xz;
float beaconDistance=length(offset);
if (beaconDistance<18.) {
 float bulbHeight=1.55+swell(beaconAnchor,time).x;
 vec3 towardLamp=normalize(vec3(offset.x,bulbHeight-world.y,offset.y));
 float glint=max(dot(refl,towardLamp),0.);
 float glintStrength=pow(glint,175.)+.19*pow(glint,37.);
 float attenuation=1./(1.+.049*beaconDistance*beaconDistance);
 vec2 toBuoy=beaconAnchor-cameraPosition.xz;
 float rayLength=max(.01,length(toBuoy));
 vec2 axis=toBuoy/rayLength;
 float along=dot(offset,axis);
 float side=abs(offset.x*axis.y-offset.y*axis.x);
 float band=exp(-pow(side/(.16+.066*max(along,0.)),2.))*smoothstep(-.4,.60,along)
           *(1.-smoothstep(rayLength*.94,rayLength,along));
 float crests=dot(n.xz,axis)+.06*sin(dot(uv,vec2(4.1,7.4))-time*1.62)+.032*micro.x;
 float ripples=.49+.51*sin(13.*along+16.*world.y+2.8*noise(uv*13.));
 float fragments=smoothstep(.52,.91,ripples+1.25*crests)*smoothstep(.62,.93,glint);
 // Снижаем постоянную яркость следа и ослабляем малые значения импульса.
 float lampPower=.94+.65*buoyFlash*buoyFlash;
 col+=vec3(3.1,1.40,.38)*glintStrength*attenuation*lampPower;
 col+=vec3(1.12,.52,.14)*band*fragments*(.55+.45*glint)*lampPower;
}`;
