import {
	BoxGeometry,
	type BufferGeometry,
	CanvasTexture,
	Color,
	CylinderGeometry,
	DoubleSide,
	ExtrudeGeometry,
	Group,
	type Material,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry,
	ShaderMaterial,
	Shape,
	ShapeGeometry,
	SRGBColorSpace,
	TorusGeometry
} from 'three';
import { townUniforms } from './town';

const END = `
#include <colorspace_fragment>
}`;

const holo = (color: string, opacity: number) =>
	new ShaderMaterial({
		transparent: true,
		side: DoubleSide,
		depthWrite: opacity > 0.7,
		uniforms: {
			col: { value: new Color(color) },
			o: { value: opacity },
			time: townUniforms.time,
			night: townUniforms.night
		},
		vertexShader: `varying vec3 n,v,w;
void main(){vec4 m=modelMatrix*vec4(position,1.);w=m.xyz;n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-m.xyz);gl_Position=projectionMatrix*viewMatrix*m;}`,
		fragmentShader: `uniform vec3 col;uniform float o,time,night;varying vec3 n,v,w;
void main(){float f=pow(1.-abs(dot(normalize(n),v)),1.8);float l=.68+.38*abs(dot(normalize(n),normalize(vec3(.4,.85,.35))));
float s=.94+.06*sin(w.y*60.-time*4.);gl_FragColor=vec4(col*l*s+f*.45+col*night*.15,clamp(o+f*.5,0.,1.));${END}`
	});

function piece(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
	const mesh = new Mesh(geometry, material);
	mesh.position.set(x, y, z);
	mesh.renderOrder = 4;
	return mesh;
}

export interface Landmark {
	group: Group;
	/** 매 순간 움직이는 부분 */
	animate: (t: number) => void;
	dispose: () => void;
}

/** 떠 있는 받침과 위로 퍼지는 빛 */
function makeBase(color: string): Group {
	const group = new Group();
	const beam = piece(
		new CylinderGeometry(1.08, 1, 2.4, 48, 1, true),
		new ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: DoubleSide,
			uniforms: { col: { value: new Color(color) }, night: townUniforms.night },
			vertexShader: `varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
			fragmentShader: `uniform vec3 col;uniform float night;varying float y;void main(){gl_FragColor=vec4(col+.25,pow(1.-y,2.2)*(.2+.2*night));${END}`
		}),
		0,
		1.3
	);
	beam.renderOrder = 6;
	group.add(
		piece(new CylinderGeometry(1.12, 1.2, 0.1, 48), holo('#ffffff', 0.8), 0, 0.09),
		piece(new TorusGeometry(1.2, 0.035, 8, 64).rotateX(Math.PI / 2), holo(color, 0.95), 0, 0.14),
		beam
	);
	return group;
}

function disposeGroup(group: Group) {
	group.traverse((o) => {
		const mesh = o as Mesh;
		if (!mesh.isMesh) return;
		mesh.geometry.dispose();
		for (const m of [mesh.material].flat()) {
			(m as MeshStandardMaterial).map?.dispose();
			m.dispose();
		}
	});
}

export function makeArena(): Landmark {
	const group = makeBase('#ff6b4a');
	const red = holo('#e2503c', 0.95);
	const cream = holo('#fff1dd', 0.92);
	const gold = holo('#ffc04d', 0.97);
	for (let k = 0; k < 3; k++) {
		const r = 0.62 + k * 0.15;
		group.add(
			piece(new CylinderGeometry(r, r - 0.06, 0.2 + k * 0.1, 48, 1, true), k % 2 ? red : cream, 0, 0.24 + k * 0.06)
		);
	}
	group.add(
		piece(new CylinderGeometry(0.56, 0.56, 0.04, 40), holo('#ffb27a', 0.9), 0, 0.17),
		piece(new TorusGeometry(0.92, 0.045, 8, 64).rotateX(Math.PI / 2), gold, 0, 0.52)
	);
	const pennant = new Shape();
	pennant.moveTo(0, 0.12);
	pennant.lineTo(0.3, 0);
	pennant.lineTo(0, -0.1);
	const flags: Mesh[] = [];
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2 + 0.3;
		const [x, z] = [Math.sin(a) * 0.93, Math.cos(a) * 0.93];
		const flag = piece(new ShapeGeometry(pennant), k % 2 ? gold : red, x, 0.97, z);
		flags.push(flag);
		group.add(piece(new CylinderGeometry(0.022, 0.03, 0.62, 8), cream, x, 0.76, z), flag);
	}
	const shape = new Shape();
	shape.moveTo(0.1, 0.5);
	for (const [x, y] of [
		[-0.22, -0.04],
		[-0.02, -0.04],
		[-0.1, -0.5],
		[0.22, 0.08],
		[0.02, 0.08]
	]) {
		shape.lineTo(x, y);
	}
	shape.closePath();
	const bolt = piece(
		new ExtrudeGeometry(shape, {
			depth: 0.1,
			bevelSize: 0.02,
			bevelThickness: 0.02,
			bevelSegments: 2
		}).translate(0, 0, -0.05),
		gold
	);
	bolt.scale.setScalar(0.85);
	group.add(bolt);
	return {
		group,
		animate(t) {
			bolt.rotation.y = t * 1.1;
			bolt.position.y = 1.14 + Math.sin(t * 1.8) * 0.05;
			flags.forEach((flag, k) => (flag.rotation.y = 1.1 + Math.sin(t * 3 + k) * 0.25));
		},
		dispose: () => disposeGroup(group)
	};
}

function packTexture(): CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 384;
	const x = canvas.getContext('2d')!;
	const fill = x.createLinearGradient(0, 0, 256, 384);
	fill.addColorStop(0, '#ff8a4c');
	fill.addColorStop(0.5, '#f04f6d');
	fill.addColorStop(1, '#7a4fd0');
	x.fillStyle = fill;
	x.fillRect(0, 0, 256, 384);
	x.fillStyle = '#fff3';
	for (let k = 0; k < 9; k++) {
		x.beginPath();
		x.moveTo(128, 200);
		x.arc(128, 200, 330, k * 0.7, k * 0.7 + 0.3);
		x.fill();
	}
	for (const y of [0, 356]) {
		x.fillStyle = '#ffffffd0';
		x.fillRect(0, y, 256, 28);
		x.fillStyle = '#c9d3e0';
		for (let k = 0; k < 32; k++) x.fillRect(k * 8, y, 3, 28);
	}
	for (const [color, w, h] of [
		['#fff', 68, 96],
		['#ffc04d', 44, 62]
	] as const) {
		x.fillStyle = color;
		x.beginPath();
		x.moveTo(128, 200 - h);
		x.lineTo(128 + w, 200);
		x.lineTo(128, 200 + h);
		x.lineTo(128 - w, 200);
		x.fill();
	}
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	return texture;
}

export function makeShop(): Landmark {
	const group = makeBase('#1fb0bf');
	const sea = holo('#1a97a6', 0.95);
	const cream = holo('#fff6e6', 0.95);
	const goods = [holo('#ffc04d', 0.97), holo('#d9483b', 0.95), sea, holo('#8d6ad0', 0.95)];
	group.add(
		piece(new BoxGeometry(1.2, 0.62, 0.78), cream, 0, 0.45, -0.12),
		piece(new BoxGeometry(1.3, 0.1, 0.9), sea, 0, 0.8, -0.12),
		piece(new BoxGeometry(0.98, 0.2, 0.16), holo('#e59a5a', 0.95), 0, 0.24, 0.36),
		piece(new BoxGeometry(0.92, 0.3, 0.02), holo('#0f5a68', 0.95), 0, 0.52, 0.275)
	);
	for (let k = 0; k < 6; k++) {
		const awning = piece(
			new CylinderGeometry(0.34, 0.34, 0.215, 10, 1, true, 0, Math.PI / 2).rotateZ(Math.PI / 2),
			k % 2 ? cream : sea,
			-0.5375 + k * 0.215,
			0.5,
			0.22
		);
		awning.rotation.x = -0.12;
		group.add(awning);
	}
	goods.forEach((m, k) =>
		group.add(piece(new BoxGeometry(0.15, 0.22, 0.04), m, -0.33 + k * 0.22, 0.45, 0.36))
	);
	const curved = new PlaneGeometry(0.62, 0.93, 12, 12);
	const p = curved.attributes.position;
	for (let i = 0; i < p.count; i++) {
		p.setZ(i, 0.07 * Math.cos((p.getX(i) / 0.31) * 1.5) * Math.cos((p.getY(i) / 0.47) * 1.5));
	}
	curved.computeVertexNormals();
	const map = packTexture();
	const foil = new MeshStandardMaterial({
		map,
		metalness: 0.35,
		roughness: 0.35,
		emissive: '#fff',
		emissiveMap: map,
		emissiveIntensity: 0.42
	});
	const pack = new Group();
	const back = piece(curved, foil);
	back.rotation.y = Math.PI;
	pack.add(piece(curved, foil), back);
	for (const side of pack.children) side.renderOrder = 5;
	group.add(pack);
	return {
		group,
		animate(t) {
			pack.rotation.y = Math.sin(t * 0.9) * 0.5;
			pack.position.y = 1.52 + Math.sin(t * 1.8 + 1) * 0.05;
		},
		dispose: () => disposeGroup(group)
	};
}
