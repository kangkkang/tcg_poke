<script lang="ts">
	interface Props {
		/** 공격할 내 포켓몬의 자리 이름 */
		from: string;
		/** 누를 수 있는 자리. 맨 앞을 화살표로 가리킨다 */
		targets: { slot: string; text: string }[];
	}

	let { from, targets }: Props = $props();

	const LABEL_HALF = 66;
	let root = $state<HTMLElement | null>(null);
	let path = $state('');
	let head = $state({ x: 0, y: 0, turn: 0 });
	let labels = $state.raw<{ text: string; x: number; y: number; aside: boolean }[]>([]);

	function measure() {
		const table = root?.closest('.tac-table');
		if (!root || !table) return;
		const base = root.getBoundingClientRect();
		const rectOf = (slot: string) => {
			const r = table.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();
			return r && { x: r.left - base.left + r.width / 2, top: r.top - base.top, w: r.width, h: r.height };
		};
		labels = targets.flatMap(({ slot, text }) => {
			const r = rectOf(slot);
			if (!r || !text) return [];
			// 작은 대기 카드에서는 화살촉과 겹치지 않게 오른쪽 아래로 뺀다
			const aside = slot.startsWith('opp-bench');
			const x = aside
				? Math.min(base.width - LABEL_HALF * 2, r.x + r.w * 0.3)
				: Math.min(base.width - LABEL_HALF, Math.max(LABEL_HALF, r.x));
			return [{ text, x, y: r.top + r.h + 3, aside }];
		});
		const a = rectOf(from);
		const b = targets[0] && rectOf(targets[0].slot);
		if (!a || !b) return void (path = '');
		if (targets[0].slot === from) {
			// 나에게 쓰는 기술은 카드 위로 한 바퀴 돌아 내려온다
			const y = a.top + a.h * 0.34;
			const end = { x: a.x - a.w * 0.16, y };
			path = `M${a.x + a.w * 0.3} ${y} C${a.x + a.w * 0.62} ${y - a.h * 0.62} ${a.x - a.w * 0.5} ${y - a.h * 0.66} ${end.x} ${end.y}`;
			head = { ...end, turn: 64 };
			return;
		}
		const start = { x: a.x, y: a.top + a.h * (b.top > a.top ? 0.8 : 0.02) };
		const end = { x: b.x, y: b.top + b.h * (b.top > a.top ? 0.3 : 0.72) };
		const dx = end.x - start.x;
		const dy = end.y - start.y;
		const length = Math.hypot(dx, dy) || 1;
		// 두 줄 사이의 빈 곳에서 꺾어 다른 포켓몬을 가리지 않고, 상대 카드에는 아래에서 들어간다.
		// 같은 줄에 있으면 곧은 선이 되므로 화면 안쪽으로 부풀린다
		const inward = start.x < base.width / 2 ? 1 : -1;
		const bow = Math.max(0, 1 - Math.abs(dx) / 90) * Math.min(90, length * 0.5) * inward;
		const c1 = { x: start.x + bow, y: start.y + dy * 0.62 };
		const c2 = { x: end.x + bow, y: end.y - dy * 0.68 };
		path = `M${start.x} ${start.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
		head = { ...end, turn: (Math.atan2(end.y - c2.y, end.x - c2.x) * 180) / Math.PI };
	}

	$effect(() => {
		void from;
		void targets;
		measure();
		window.addEventListener('resize', measure);
		return () => window.removeEventListener('resize', measure);
	});
</script>

<div class="aim" bind:this={root}>
	{#if path}
		<svg aria-hidden="true">
			<path class="shadow" d={path} />
			<path class="dots" d={path} />
			<g transform="translate({head.x} {head.y}) rotate({head.turn})">
				<path class="tip" d="M-6 -15 L20 0 L-6 15 L0 0 Z" />
			</g>
		</svg>
	{/if}
	{#each labels as label, i (i)}
		<span class:current={i === 0} class:aside={label.aside} style="left:{label.x}px; top:{label.y}px">
			{label.text}
		</span>
	{/each}
</div>

<style>
	.aim {
		position: absolute;
		inset: 0;
		z-index: 21;
		pointer-events: none;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		opacity: 0.85;
	}
	.shadow,
	.dots {
		fill: none;
		stroke-linecap: round;
		stroke-dasharray: 5 17;
		animation: flow 0.75s linear infinite;
	}
	.shadow {
		stroke: rgba(3, 7, 18, 0.6);
		stroke-width: 12;
	}
	.dots {
		stroke: #fde047;
		stroke-width: 8;
	}
	.tip {
		fill: #fde047;
		stroke: rgba(3, 7, 18, 0.55);
		stroke-width: 2;
		stroke-linejoin: round;
		animation: nudge 0.75s ease-in-out infinite alternate;
	}
	span {
		position: absolute;
		padding: 0.18rem 0.6rem;
		transform: translateX(-50%);
		border-radius: 99px;
		background: #334155;
		color: #f8fafc;
		font-size: 0.8rem;
		font-weight: 800;
		white-space: nowrap;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
	}
	span.aside {
		transform: none;
	}
	span.current {
		z-index: 1;
		background: #dc2626;
		font-size: 0.86rem;
	}
	:global(.calm) :is(.shadow, .dots, .tip) {
		animation-play-state: paused;
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -22;
		}
	}
	@keyframes nudge {
		to {
			transform: translateX(6px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.shadow,
		.dots,
		.tip {
			animation: none;
		}
	}
</style>
