<script lang="ts">
	import type { ChainLink } from './battle-vfx';

	interface Props {
		links: ChainLink[];
	}

	let { links }: Props = $props();

	interface Rect {
		x: number;
		y: number;
		w: number;
		h: number;
	}
	interface Drawn {
		link: ChainLink;
		from: Rect;
		rings: { x: number; y: number; turn: number; flat: boolean }[];
		tag: { x: number; y: number };
	}

	const RING_GAP = 12;
	const TAG_HALF_WIDTH = 92;

	let root = $state<HTMLElement | null>(null);
	let drawn = $state.raw<Drawn[]>([]);

	/** 사각형 중심에서 상대 쪽으로 뻗은 선이 테두리와 만나는 점 */
	function edge(rect: Rect, dx: number, dy: number) {
		const scale = Math.min(
			dx ? rect.w / 2 / Math.abs(dx) : Infinity,
			dy ? rect.h / 2 / Math.abs(dy) : Infinity
		);
		return { x: rect.x + dx * scale, y: rect.y + dy * scale };
	}

	function measure() {
		const table = root?.closest('.tac-table');
		if (!root || !table) return;
		const base = root.getBoundingClientRect();
		const rectOf = (slot: string): Rect | null => {
			const r = table.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();
			return r
				? { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width, h: r.height }
				: null;
		};
		drawn = links.flatMap((link) => {
			const from = rectOf(link.from);
			if (!from) return [];
			const to = link.to && link.to !== link.from ? rectOf(link.to) : null;
			const rings: Drawn['rings'] = [];
			let tag = { x: from.x, y: from.y + from.h / 2 + 18 };
			if (to) {
				const dx = to.x - from.x;
				const dy = to.y - from.y;
				const a = edge(from, dx, dy);
				const b = edge(to, -dx, -dy);
				// 사슬 끝이 카드 테두리에 걸쳐 보이게 조금 안쪽까지 잇는다
				const length = Math.hypot(b.x - a.x, b.y - a.y) + 22;
				const count = Math.max(3, Math.round(length / RING_GAP));
				const turn = (Math.atan2(dy, dx) * 180) / Math.PI;
				const step = length / count / Math.hypot(dx, dy);
				for (let i = 0; i <= count; i += 1) {
					const along = step * i;
					rings.push({ x: a.x + dx * along, y: a.y + dy * along, turn, flat: i % 2 === 1 });
				}
				const side = (a.x + b.x) / 2 < base.width / 2 ? 1 : -1;
				tag = { x: (a.x + b.x) / 2 + side * (TAG_HALF_WIDTH + 14), y: (a.y + b.y) / 2 };
			}
			tag.x = Math.min(base.width - TAG_HALF_WIDTH - 8, Math.max(TAG_HALF_WIDTH + 8, tag.x));
			return [{ link, from, rings, tag }];
		});
	}

	$effect(() => {
		void links;
		measure();
		window.addEventListener('resize', measure);
		return () => window.removeEventListener('resize', measure);
	});
</script>

<div class="chain-links" bind:this={root}>
	{#each drawn as { link, from, rings, tag } (link.id)}
		<div class="link {link.tone} {link.state}">
			<svg aria-hidden="true">
				{#each rings as ring, i (i)}
					<g transform="translate({ring.x.toFixed(1)} {ring.y.toFixed(1)}) rotate({ring.turn.toFixed(1)})">
						<ellipse
							class:flat={ring.flat}
							rx="8.5"
							ry={ring.flat ? 1.4 : 4.8}
							style="--i:{i}; --fly:{((i * 37) % 21) - 10}px"
						/>
					</g>
				{/each}
			</svg>
			<span
				class="frame"
				style="left:{from.x - from.w / 2}px; top:{from.y - from.h / 2}px; width:{from.w}px; height:{from.h}px"
			></span>
			<b class="number" style="left:{from.x + from.w / 2}px; top:{from.y - from.h / 2}px">{link.order}</b>
			{#if link.label}
				<span class="tag" style="left:{tag.x}px; top:{tag.y}px">{link.label}</span>
			{/if}
		</div>
	{/each}
</div>

<style>
	.chain-links {
		position: absolute;
		inset: 0;
		z-index: 22;
		pointer-events: none;
	}
	.link {
		--tone: #fb4b66;
	}
	.link.trap {
		--tone: #c084fc;
	}
	/* 앞 순서는 함정 효과가 끝날 때까지 기다린다 */
	.link.waiting {
		--tone: #8391a8;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	ellipse {
		fill: none;
		stroke: var(--tone);
		stroke-width: 3;
		transition: stroke 0.2s;
		animation: ringIn 0.16s calc(var(--i) * 22ms) ease-out backwards;
	}
	ellipse.flat {
		fill: var(--tone);
		stroke-width: 1;
	}
	.broken ellipse {
		animation: ringBreak 0.42s ease-in forwards;
	}
	.broken :is(.frame, .number, .tag) {
		opacity: 0;
		transition: opacity 0.25s;
	}
	.frame {
		position: absolute;
		border: 3px solid var(--tone);
		border-radius: 12px;
		box-shadow: 0 0 18px var(--tone);
	}
	.number {
		position: absolute;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		margin: -15px 0 0 -15px;
		border: 2.5px solid #fff;
		border-radius: 50%;
		background: color-mix(in srgb, var(--tone) 78%, #1b0b2e);
		box-shadow: 0 3px 10px rgba(0, 0, 0, 0.7);
		color: #fff;
		font-size: 1.05rem;
		font-weight: 900;
		animation: numberIn 0.24s cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	.tag {
		position: absolute;
		max-width: 184px;
		padding: 0.32rem 0.75rem;
		transform: translate(-50%, -50%);
		border: 2px solid var(--tone);
		border-radius: 99px;
		background: #0b1222;
		color: #f8fafc;
		font-size: 0.88rem;
		font-weight: 800;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	@keyframes ringIn {
		from {
			opacity: 0;
			transform: scale(2.2);
		}
	}
	@keyframes ringBreak {
		to {
			opacity: 0;
			transform: translate(calc(var(--fly) * 1.6), calc(var(--fly) * 3)) rotate(24deg)
				scale(0.6);
		}
	}
	@keyframes numberIn {
		from {
			opacity: 0;
			transform: scale(2);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		ellipse,
		.number {
			animation: none;
		}
		.broken ellipse {
			animation: none;
			opacity: 0;
		}
	}
</style>
