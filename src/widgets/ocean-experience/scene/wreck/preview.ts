import type { Vector3 } from "three";

export function wreckKeelPose(aspect: number, eye: Vector3, target: Vector3) {
	const portrait = Math.max(0, Math.min(1, (1.35 - aspect) / .7));
	eye.set(-18.1 - 2.4 * portrait, -49, 10.7 + 1.8 * portrait);
	target.set(-3.6, -48.1, -6.7);
	// Перевод 35 мм при ширине сенсора 36 мм в вертикальный FOV Three.js.
	const studioFov = 2 * Math.atan(18 / (35 * aspect)) * 180 / Math.PI;
	return Math.min(63, studioFov);
}

export const wreckContactGlsl = `
float wreckContact(vec3 point) {
  float x=point.x;
  if(x < -14.5 || x > 13. || point.y > -49.5) return 0.;
  // Продольная и поперечная формы повторяют нижнюю грань корпуса в метрах по пробам BVH.
  float keelZ=mix(-5.7,-4.95,smoothstep(-14.,-1.,x))-.72*smoothstep(2.,12.,x);
  float beam=(2.13+.92*smoothstep(-13.,-7.,x))*(1.-.41*smoothstep(9.,13.,x));
  float offKeel=abs(point.z-keelZ);
  float beamPosition=offKeel/beam;
  float bow=max(0.,-x-5.);
  float stern=max(0.,x-9.);
  float lowerHull=-52.4-.105*x+.013*bow*bow+.065*stern*stern;
  lowerHull+=.41*offKeel+1.72*pow(max(0.,beamPosition-.65),2.);
  float gap=max(0.,lowerHull-point.y);
  float span=smoothstep(-14.5,-11.8,x)*(1.-smoothstep(10.2,13.,x));
  float diffusePenumbra=(1.-smoothstep(.48,1.48,beamPosition))*(1.-smoothstep(.45,5.1,gap));
  float crease=(1.-smoothstep(.23,.89,beamPosition))*(1.-smoothstep(.08,1.2,gap));
  return span*(.21*diffusePenumbra+.36*crease);
}
`;
