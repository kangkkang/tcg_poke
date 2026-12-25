/** 기절할 때 그림을 조각내 흩뿌린다. GPU 없이도 되도록 2D 캔버스로 그린다 */
export type ShatterStyle = 'pixels' | 'glass';

export interface ShatterBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

interface Piece {
	source: CanvasImageSource;
	sx: number;
	sy: number;
	sw: number;
	sh: number;
	/** 처음 가운데 자리 */
	x: number;
	y: number;
	w: number;
	h: number;
	vx: number;
	vy: number;
	spin: number;
	/** 흩어지기 시작하는 시각과 걸리는 시간(전체를 1로) */
	from: number;
	life: number;
}

export const SHATTER_MS = 820;
const PIXEL_COLUMNS = 22;
const SHARD_SPOKES = 12;
const SHARD_RINGS = [0, 0.3, 0.64, 1.3];
const MAX_SCALE = 2;

function pixelPieces(img: HTMLImageElement, box: ShatterBox): Piece[] {
	const size = box.width / PIXEL_COLUMNS;
	const rows = Math.ceil(box.height / size);
	const unit = img.naturalWidth / box.width;
	const pieces: Piece[] = [];
	for (let r = 0; r < rows; r += 1) {
		for (let c = 0; c < PIXEL_COLUMNS; c += 1) {
			const h = Math.min(size, box.height - r * size);
			pieces.push({
				source: img,
				sx: c * size * unit,
				sy: r * size * unit,
				sw: size * unit,
				sh: h * unit,
				x: box.x + (c + 0.5) * size,
				y: box.y + r * size + h / 2,
				// 조각 사이에 금이 보이지 않게 조금 겹친다
				w: size + 0.6,
				h: h + 0.6,
				vx: (Math.random() - 0.38) * box.width * 0.5,
				vy: -(0.2 + Math.random() * 0.5) * box.height,
				spin: 0,
				from: (r / rows) * 0.44 + Math.random() * 0.12,
				life: 0.42
			});
		}
	}
	return pieces;
}

function glassPieces(img: HTMLImageElement, box: ShatterBox, scale: number): Piece[] {
	const cx = box.width / 2;
	const cy = box.height / 2;
	const jitter = SHARD_RINGS.map(() =>
		Array.from({ length: SHARD_SPOKES }, () => 0.85 + Math.random() * 0.3)
	);
	const point = (ring: number, spoke: number) => {
		const s = spoke % SHARD_SPOKES;
		const angle = ((s + 0.3 * jitter[0][s]) / SHARD_SPOKES) * Math.PI * 2;
		const reach = SHARD_RINGS[ring] * jitter[ring][s];
		return { x: cx + Math.cos(angle) * reach * cx, y: cy + Math.sin(angle) * reach * cy };
	};
	const pieces: Piece[] = [];
	for (let ring = 0; ring < SHARD_RINGS.length - 1; ring += 1) {
		for (let s = 0; s < SHARD_SPOKES; s += 1) {
			const corners =
				ring === 0
					? [point(0, 0), point(1, s), point(1, s + 1)]
					: [point(ring, s), point(ring, s + 1), point(ring + 1, s + 1), point(ring + 1, s)];
			const left = Math.min(...corners.map((p) => p.x)) - 1;
			const top = Math.min(...corners.map((p) => p.y)) - 1;
			const w = Math.max(...corners.map((p) => p.x)) - left + 1;
			const h = Math.max(...corners.map((p) => p.y)) - top + 1;
			const shard = document.createElement('canvas');
			shard.width = Math.max(1, Math.ceil(w * scale));
			shard.height = Math.max(1, Math.ceil(h * scale));
			const ctx = shard.getContext('2d');
			if (!ctx) continue;
			ctx.scale(scale, scale);
			ctx.translate(-left, -top);
			ctx.beginPath();
			corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
			ctx.closePath();
			ctx.save();
			ctx.clip();
			ctx.drawImage(img, 0, 0, box.width, box.height);
			ctx.fillStyle = `rgba(255,255,255,${(0.04 + Math.random() * 0.16).toFixed(2)})`;
			ctx.fill();
			ctx.restore();
			ctx.strokeStyle = 'rgba(210,242,255,0.8)';
			ctx.lineWidth = 1;
			ctx.stroke();
			const mx = left + w / 2;
			const my = top + h / 2;
			pieces.push({
				source: shard,
				sx: 0,
				sy: 0,
				sw: shard.width,
				sh: shard.height,
				x: box.x + mx,
				y: box.y + my,
				w,
				h,
				vx: (mx - cx) * (1 + Math.random() * 0.6),
				vy: (my - cy) * (1 + Math.random() * 0.5) - box.height * 0.12,
				spin: (Math.random() - 0.5) * 2.4,
				from: 0.12,
				life: 0.88
			});
		}
	}
	return pieces;
}

/** 조각이 흩어지는 애니메이션을 시작하고, 멈추는 함수를 돌려준다 */
export function playShatter(
	canvas: HTMLCanvasElement,
	img: HTMLImageElement,
	box: ShatterBox,
	style: ShatterStyle,
	color: string
): () => void {
	const scale = Math.min(window.devicePixelRatio || 1, MAX_SCALE);
	canvas.width = Math.round(canvas.clientWidth * scale);
	canvas.height = Math.round(canvas.clientHeight * scale);
	const ctx = canvas.getContext('2d');
	if (!ctx) return () => {};
	const pieces = style === 'glass' ? glassPieces(img, box, scale) : pixelPieces(img, box);
	const cx = box.x + box.width / 2;
	const cy = box.y + box.height / 2;
	const start = performance.now();
	let raf = 0;

	const drawBurst = (t: number) => {
		const k = (t - 0.1) / 0.55;
		if (k <= 0 || k >= 1) return;
		const reach = box.width * (0.35 + 0.65 * (1 - (1 - k) ** 3));
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha = (1 - k) * 0.9;
		const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
		glow.addColorStop(0, '#ffffff');
		glow.addColorStop(0.25, color);
		glow.addColorStop(1, 'transparent');
		ctx.fillStyle = glow;
		ctx.beginPath();
		ctx.arc(cx, cy, reach, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = color;
		ctx.lineWidth = 2.5 * (1 - k) + 0.5;
		ctx.beginPath();
		ctx.arc(cx, cy, reach * 0.95, 0, Math.PI * 2);
		ctx.stroke();
		ctx.globalCompositeOperation = 'source-over';
	};

	const frame = (now: number) => {
		const t = Math.min(1, (now - start) / SHATTER_MS);
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		ctx.globalAlpha = 1;
		ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
		if (style === 'glass') drawBurst(t);
		for (const p of pieces) {
			const k = Math.max(0, Math.min(1, (t - p.from) / p.life));
			if (k >= 1) continue;
			const move = style === 'glass' ? 1 - (1 - k) ** 2 : k * k;
			const shrink = style === 'glass' ? 1 - k * 0.25 : 1 - k * 0.6;
			const x = p.x + p.vx * move;
			const y = p.y + p.vy * move + (style === 'glass' ? box.height * 0.3 * k * k : 0);
			ctx.globalAlpha = style === 'glass' ? Math.min(1, (1 - k) * 2) : 1 - k * k;
			if (p.spin && k > 0) {
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate(p.spin * move);
				ctx.drawImage(
					p.source, p.sx, p.sy, p.sw, p.sh,
					(-p.w * shrink) / 2, (-p.h * shrink) / 2, p.w * shrink, p.h * shrink
				);
				ctx.restore();
			} else {
				const w = p.w * shrink;
				const h = p.h * shrink;
				ctx.drawImage(p.source, p.sx, p.sy, p.sw, p.sh, x - w / 2, y - h / 2, w, h);
			}
		}
		raf = t < 1 ? requestAnimationFrame(frame) : 0;
	};
	frame(start);
	return () => cancelAnimationFrame(raf);
}
