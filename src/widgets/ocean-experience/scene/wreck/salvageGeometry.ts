import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

const tau = Math.PI * 2;
type Point = [number, number, number];

// Сеть, оборванный провод и колонии на стойках привязаны к шпангоутам из build_wreck.py.
// Одна сетка хранит и статичные детали, и свободные концы. У них разный вес течения.
export function salvageGeometry() {
	let seed = 12631;
	const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
	const position: number[] = [], color: number[] = [], flow: number[] = [], indices: number[] = [];
	const copper = new Color("#99623b"), cable = new Color("#333433"), line = new Color("#827656");
	const vertex = (p:Point, tint:Color, gain=1, weight=0, phase=0) => {
		position.push(...p);
		color.push(tint.r*gain,tint.g*gain,tint.b*gain);
		flow.push(weight,phase);
		return position.length/3-1;
	};
	const join = (a:number,b:number,c:number,d:number) => indices.push(a,b,c,b,d,c);
	const axis = new Vector3(), side = new Vector3(), binormal = new Vector3();
	const tube = (points:Point[], radius:number, tint:Color, weight:(i:number)=> number) => {
		for(let i=0;i<points.length;i++){
			const a=points[i], b=points[i-1]??a, c=points[i+1]??a;
			axis.set(c[0]-b[0],c[1]-b[1],c[2]-b[2]).normalize();
			side.set(axis.y,-axis.x,0).normalize().multiplyScalar(radius);
			binormal.crossVectors(axis,side);
			const start=position.length/3;
			for(let j=0;j<4;j++) {
				const offset = j%2 ? binormal : side;
				const sign = j<2 ? 1 : -1;
				vertex([a[0]+sign*offset.x,a[1]+sign*offset.y,a[2]+sign*offset.z],tint,1-.28*random(),weight(i));
				const l=start+j, k=start+(j+1)%4;
				if(i)join(l-4,k-4,l,k);
			}
		}
	};

	// Зацепленный за леер обрывок трала. Оба направления плетения сходятся в общих узлах.
	const knot=(u:number,v:number):Point => [
		1.01+2.55*u+.17*v+.027*v*Math.sin(16*u+v),
		1.01-.18*Math.sin(Math.PI*u)-1.75*v+.045*v*Math.sin(23*u),
		4.025+.15*Math.sin(3.2*v)+.075*v*Math.sin(15*u+3*v)-.04*u,
	];
	for(const sign of [-1,1]){
		for(let x=-13;x<=32;x+=2){
			const vertices: Point[]=[];
			let first=0;
			for(let y=0;y<=14;y++){
				const u=(x+y*sign)/20,v=y/14;
				if(u<0 || u>1)continue;
				if(v>.73-.15*Math.sin(17*u)+.11*random() || (u>.63&&u<.79&&v>.44))break;
				if(!vertices.length)first=y;
				vertices.push(knot(u,v));
			}
			if(vertices.length>1)tube(vertices,.009,line,i=>.52*((i+first)/14)**2);
		}
	}
	tube(Array.from({length:21},(_,i)=>knot(i/20,0)),.023,line,()=>0);

	const wire:Point[]=[[1.03,2.795,2.885],[1.10,2.68,2.993],[1.18,2.54,3.01],[1.17,2.36,3.06],[1.10,2.14,3.10],[1.07,1.94,3.14],[1.09,1.80,3.17],[1.12,1.74,3.16]];
	tube(wire,.018,cable,i=>(i/7)**2);
	for(let i=0;i<3;i++) tube([wire[7],[1.13+i*.012,1.69,3.16],[1.12+i*.034,1.66+.017*i,3.17]],.004,copper,()=>1);

	// Известковые чашечки с тёмным устьем, короткие ленты бурых водорослей.
	const crust=new Color("#b5ac8b"), kelp=new Color("#6a713e");
	const colony=(center:Point,span:number,amount:number,length:number)=>{
		const [cx,cy,cz]=center;
		for(let i=0;i<amount;i++){
			const x=cx+span*(random()-.5),y=cy+.052*(random()-.5);
			const radius=.009+.025*random(), start=position.length/3;
			const gain=.48+random()*.61;
			for(let j=0;j<6;j++){
				const dx=radius*Math.cos(j*tau/6),dy=radius*Math.sin(j*tau/6);
				vertex([x+dx,y+dy,cz-.007],crust,gain*.46);
				vertex([x+dx*.61,y+dy*.61,cz+radius],crust,gain);
				vertex([x+dx*.34,y+dy*.34,cz+radius*.54],crust,.12);
				const k=start+3*j,l=start+3*((j+1)%6);
				join(k,l,k+1,l+1);
				join(k+1,l+1,k+2,l+2);
			}
		}
		for(let i=0;i<8;i++){
			const x=cx+(random()-.5)*span, len=(.28+.72*random())*length;
			const yaw=(random()-.35)*.7;
			for(let j=0;j<=9;j++){
				const v=j/9;
				const w=(.005+.018*Math.sin(Math.PI*v))*(.4+.6*len/length);
				const xx=x+len*(yaw*v+.048*Math.sin(v*8)),yy=cy-len*v,zz=cz+.018+.09*v;
				const k=vertex([xx-w,yy,zz],kelp,.42+.48*v,v*v*.52);
				vertex([xx+w,yy,zz+w*Math.sin(v*6)],kelp,.53+.54*v,v*v*.52);
				if(j)join(k-2,k-1,k,k+1);
			}
		}
	};
	colony([1.54,1.10,2.88],.48,33,.27);
	colony([2.58,2.34,2.88],.36,22,.20);
	colony([-.99,.55,4.04],.21,18,.39);
	colony([1.34,.04,4.05],.55,32,.48);
	colony([2.82,-.005,4.02],.51,30,.60);
	colony([4.32,.006,3.99],.64,39,.63);
	colony([-.96,.012,4.04],.35,25,.45);

	// Под слоем осадка на трапе лежит старая бухта ходового конца.
	for(let j=0;j<4;j++){
		const r=.125+.024*j;
		const loop:Point[]=Array.from({length:31},(_,i)=>{
			const a=tau*i/30;
			return [.94+r*Math.cos(a),.101+.014*j+.009*Math.sin(2*a),3.37+r*Math.sin(a)*.74];
		});
		tube(loop,.017,line,()=>0);
	}
	for(let i=0;i<62;i++){
		const x=1.42+random()*1.25, y=1.12+random()*.06,z=2.91+random()*.18;
		const radius=.003+.011*random();
		const age=2+random();
		const k=vertex([x-radius,y,z],copper,.53,age);
		vertex([x+radius,y+.004,z],copper,.77,age);
		vertex([x,y+radius,z+.005],copper,.66,age);
		indices.push(k,k+1,k+2);
	}

	// Мелкая рыба держится за стойкой, выше буйрепа и по правую сторону от люка.
	const silver=new Color("#95adac");
	for(let i=0;i<6;i++) {
		const x=1.35+random()*.90,y=1.02+random()*.62,z=3.24+random()*.50, size=.14+random()*.091;
		const phase=5+i*.47;
		const fish=(u:number,v:number,w:number,gain:number)=>vertex([x+u*size,y+v*size,z+w*size],silver,gain,phase,u);
		for(const [u,r] of [[-.51,.016],[-.34,.085],[-.08,.111],[.13,.089],[.34,.028]]){
			const k=position.length/3;
			for(let j=0;j<6;j++){
				const angle=tau*j/6;
				fish(u,r*Math.sin(angle),r*.61*Math.cos(angle),.64-.32*Math.sin(angle));
				const l=k+j,m=k+(j+1)%6;
				if(u>-.50)join(l-6,m-6,l,m);
			}
		}
		const tail=fish(.31,0,0,.68);
		fish(.53,.13,0,.38);fish(.46,0,.016,.54);fish(.53,-.115,0,.41);
		indices.push(tail,tail+1,tail+2,tail,tail+2,tail+3);
	}
	const geo = new BufferGeometry();
	geo.setAttribute("position",new Float32BufferAttribute(position,3));
	geo.setAttribute("color",new Float32BufferAttribute(color,3));
	geo.setAttribute("flow",new Float32BufferAttribute(flow,2));
	geo.setIndex(indices);
	geo.computeVertexNormals();
	geo.computeBoundingSphere();
	if(geo.boundingSphere)geo.boundingSphere.radius+=1.3;
	return geo;
}
