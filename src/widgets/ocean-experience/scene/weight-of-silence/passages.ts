import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import { emergence } from "../../model/waterline";

const level = emergence.point.y;
export const breach = [emergence.point.x, level, emergence.point.z] as const;
export const crossing = emergence.second;
const course = new CatmullRomCurve3([
	[161,-197,-261], [165,-195,-266], [166,-193.6,-268], [168,-193,-271],
	[174,-188.8,-279], [179.5,-183.8,-286], [184,-178.4,-291], [...breach],
	[189,level+3,-298],
].map(v=>new Vector3(...v)));

// Поворот и остановка принадлежат пути. Без прокрутки продолжается лишь дыхание.
export function followGuide(second:number, point:Vector3) {
	const t = MathUtils.clamp((second-130)/40,0,1);
	return course.getPoint(t, point);
}

export function crossingPulse(second:number) {
	return MathUtils.smoothstep(second,154,163)*(1-MathUtils.smoothstep(second,165,171));
}
