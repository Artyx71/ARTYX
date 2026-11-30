// У пар плавательных ножек общая ось гребка. Задние пары начинают ход раньше передних.
export const krillMotion = `
	vec3 krillPose(vec3 p, vec3 joint, float phase) {
		float pairIndex = floor(joint.z+.5);
		if (pairIndex > 0.) {
			float cycle = phase + .94*(pairIndex-1.);
			float angle = .55*sin(cycle)+.15*sin(cycle*2.-.68);
			float c = cos(angle), s = sin(angle);
			p.xy = joint.xy + mat2(c,s,-s,c)*(p.xy-joint.xy);
		} else {
			float rear = smoothstep(.095,.55,p.x);
			p.y += .027*rear*sin(.23*phase-2.1*rear);
		}
		return p;
	}
`;
