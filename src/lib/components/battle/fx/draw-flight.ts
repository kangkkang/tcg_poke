/**
 * 덱에서 손패로 카드가 날아오는 연출.
 *
 * 카드를 따로 복사하지 않고 손패에 새로 생긴 요소를 덱 위치에서 제자리로 움직인다.
 * 직전에 덱에 있던 카드만 날아오므로, 프라이즈나 판에서 돌아온 카드는 건드리지 않는다.
 */
export type HandSide = 'me' | 'opp';

const FLIGHT = {
	me: { stagger: 110, duration: 440, flipFrom: 90, flipMs: 250, rise: 34 },
	opp: { stagger: 80, duration: 400, flipFrom: 0, flipMs: 0, rise: -22 }
};
export const GLOW_MS = 850;
const FRAMES = 24;

/** 한쪽이 여러 장을 차례로 뽑는 데 걸리는 시간 */
export const dealMs = (side: HandSide, count: number) =>
	(count - 1) * FLIGHT[side].stagger + FLIGHT[side].duration + 80;

interface FlightOptions {
	side: HandSide;
	/** 손패에서 기울어진 각도 */
	angle: number;
	/** 날아오는 동안 덮어 둘 뒷면. 뒤집지 않는 카드는 null */
	back: string | null;
	/** 뒤집힌 뒤 테두리에 빛이 한 바퀴 돈다 */
	glow: boolean;
	/** 덱에서 일어나는 이펙트를 기다리는 시간 */
	waitMs: number;
}

export class DrawFlights {
	#inDeck = new Set<string>();
	#running = new Set<Animation>();
	#shiny: HTMLElement[] = [];
	#waiting = new Map<HTMLElement, () => void>();
	#order = { me: 0, opp: 0 };
	#paused = false;

	remember(ids: string[]) {
		this.#inDeck = new Set(ids);
	}

	/** 다른 창이 판을 가리는 동안 멈췄다가 이어 간다 */
	setPaused(paused: boolean) {
		this.#paused = paused;
		for (const anim of this.#running) {
			if (paused) anim.pause();
			else anim.play();
		}
	}

	/** 이펙트를 넘겨서 더 기다릴 것이 없으면 바로 날아온다 */
	release() {
		for (const start of [...this.#waiting.values()]) start();
	}

	finish() {
		this.release();
		for (const anim of [...this.#running]) anim.finish();
	}

	fly(card: HTMLElement, id: string, options: FlightOptions) {
		if (!this.#inDeck.delete(id)) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const { side, waitMs } = options;
		// 같은 순간에 생긴 카드는 한 장씩 차례로 날아온다
		const order = this.#order[side]++;
		if (order === 0) {
			queueMicrotask(() => {
				// 뒤에 오는 카드가 가리지 않게 마지막 카드가 꽂힌 다음에 빛난다
				const landed = (this.#order[side] - 1) * FLIGHT[side].stagger + FLIGHT[side].duration;
				this.#shiny.splice(0).forEach((shiny) => this.#glow(shiny, landed));
				this.#order[side] = 0;
			});
		}
		if (waitMs === 0) return this.#launch(card, options, order);
		// 이펙트가 카드를 보여 주는 동안 손패에는 자리만 비워 둔다
		card.style.visibility = 'hidden';
		const start = () => {
			clearTimeout(timer);
			this.#waiting.delete(card);
			card.style.visibility = '';
			if (!card.isConnected) return;
			this.#launch(card, options, order);
			this.#shiny.splice(0).forEach((shiny) => this.#glow(shiny, order * FLIGHT[side].stagger + FLIGHT[side].duration));
		};
		const timer = setTimeout(start, waitMs);
		this.#waiting.set(card, start);
	}

	#launch(card: HTMLElement, { side, angle, back: cover, glow }: FlightOptions, order: number) {
		const table = card.closest('.tac-table');
		// 가운데에서 먼저 앞면을 보여 준 카드는 그 자리에서 그대로 날아온다
		const shown = table?.querySelector(`[data-draw-from="${side}-${order}"]`);
		const deck = shown ?? table?.querySelector(`[data-deck="${side}"]`);
		if (!deck) return;
		const back = shown ? null : cover;
		const from = deck.getBoundingClientRect();
		const to = card.getBoundingClientRect();
		if (!to.width) return;

		const { stagger, duration, flipFrom, flipMs, rise } = FLIGHT[side];
		const delay = order * stagger;
		const dx = from.left + from.width / 2 - to.left - to.width / 2;
		const dy = from.top + from.height / 2 - to.top - to.height / 2;
		const startScale = from.width / card.offsetWidth;
		// 카드는 기울어진 부모 안에 있으므로 화면 거리를 부모의 방향으로 바꾼다
		const rad = (angle * Math.PI) / 180;
		const cos = Math.cos(rad);
		const sin = Math.sin(rad);
		const frames = Array.from({ length: FRAMES + 1 }, (_, i): Keyframe => {
			const k = i / FRAMES;
			const left = (1 - k) ** 3;
			const x = dx * left;
			const y = dy * left - Math.sin(Math.PI * k) * rise;
			const scale = 1 + (startScale - 1) * left;
			const flip = back ? Math.min(1, Math.max(0, (k * duration - flipFrom) / flipMs)) : 1;
			const width = Math.max(0.02, Math.abs(Math.cos(Math.PI * flip)));
			return {
				transform: `translate(${x * cos + y * sin}px, ${y * cos - x * sin}px) rotate(${-angle * left}deg) scale(${scale * width}, ${scale})`,
				opacity: i === 0 && !shown ? 0 : 1
			};
		});
		this.#run(card.animate(frames, { duration, delay, fill: 'backwards' }));

		if (back) {
			const image = document.createElement('img');
			image.className = 'draw-back';
			image.src = back;
			image.alt = '';
			card.append(image);
			const hideAt = (flipFrom + flipMs / 2) / duration;
			this.#run(
				image.animate(
					[{ opacity: 1 }, { opacity: 1, offset: hideAt }, { opacity: 0, offset: hideAt }, { opacity: 0 }],
					{ duration, delay, fill: 'both' }
				),
				() => image.remove()
			);
		}
		if (glow) this.#shiny.push(card);
	}

	#glow(card: HTMLElement, delay: number) {
		const ring = document.createElement('div');
		ring.className = 'draw-glow';
		const light = document.createElement('i');
		ring.append(light);
		card.append(ring);
		const timing = { duration: GLOW_MS, delay, fill: 'both' as const };
		const lift = [0, 14, 18, 12, 0].map((y) => ({ transform: `translateY(${-y}px)` }));
		this.#run(card.animate(lift, { duration: GLOW_MS, delay, composite: 'add' }));
		const shine = '0 0 22px 6px rgba(253, 224, 71, 0.8)';
		this.#run(
			card.animate({ boxShadow: [shine, shine, '0 0 22px 6px rgba(253, 224, 71, 0)'] }, { duration: GLOW_MS, delay })
		);
		// 옆 카드보다 앞에 보인다
		const holder = card.parentElement;
		if (holder) this.#run(holder.animate({ zIndex: [11, 11] }, { duration: GLOW_MS, delay }));
		this.#run(light.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(400deg)' }], timing));
		this.#run(
			ring.animate(
				[{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
				timing
			),
			() => ring.remove()
		);
	}

	#run(anim: Animation, cleanup?: () => void) {
		this.#running.add(anim);
		const done = () => {
			this.#running.delete(anim);
			cleanup?.();
		};
		anim.finished.then(done, done);
		if (this.#paused) anim.pause();
	}
}
