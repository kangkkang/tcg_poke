<script lang="ts">
	interface Props {
		turnsLeft: number;
		/** 화면을 보는 사람의 포켓몬이 전멸했는지 */
		mine: boolean;
		/** 전멸한 쪽의 차례인지 */
		active: boolean;
	}

	let { turnsLeft, mine, active }: Props = $props();

	const text = $derived.by(() => {
		if (!mine) return `상대 전멸 · ${turnsLeft}턴 남음`;
		if (turnsLeft > 1) return `${turnsLeft}턴 안에 포켓몬을 내보내세요`;
		return active ? '이번 턴에 못 내보내면 집니다' : '다음 내 턴이 마지막 기회입니다';
	});
</script>

<!-- 빈 출전 존 3개와 같은 자리에 흐르는 점선 테두리를 겹친다 -->
<div class="rescue" class:last={turnsLeft === 1} class:mine>
	{#each { length: 3 } as _, i (i)}
		<svg aria-hidden="true"><rect width="100%" height="100%" rx="11" /></svg>
	{/each}
	{#key turnsLeft}<span role="status">{text}</span>{/key}
</div>

<style>
	.rescue {
		--tone: #fcd34d;
		position: absolute;
		inset: 0;
		z-index: 6;
		display: flex;
		justify-content: center;
		gap: inherit;
		padding: inherit;
		pointer-events: none;
	}
	.last {
		--tone: #fb7185;
	}
	svg {
		flex-shrink: 0;
		width: var(--w);
		height: 100%;
		padding: 1.5px;
		overflow: visible;
		filter: drop-shadow(0 0 6px var(--tone));
	}
	rect {
		fill: color-mix(in srgb, var(--tone) 8%, transparent);
		stroke: var(--tone);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-dasharray: 9 11;
		transition:
			stroke 0.3s,
			fill 0.3s;
		animation: flow 1.1s linear infinite;
	}
	span {
		position: absolute;
		top: 50%;
		left: 50%;
		padding: 0.38rem 1rem;
		transform: translate(-50%, -50%);
		border: 1.5px solid var(--tone);
		border-radius: 99px;
		background: rgba(10, 16, 34, 0.86);
		box-shadow: 0 0 16px color-mix(in srgb, var(--tone) 45%, transparent);
		color: #fff;
		font-size: 0.95rem;
		font-weight: 800;
		white-space: nowrap;
		animation: chipIn 0.4s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	/* 내 쪽은 존 위 모서리에 걸쳐 어느 존이든 가리지 않는다 */
	.mine span {
		top: 8px;
	}
	.last svg {
		animation: breathe 0.8s ease-in-out infinite alternate;
	}
	:global(.calm) :is(svg, rect) {
		animation-play-state: paused;
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -20;
		}
	}
	@keyframes breathe {
		to {
			opacity: 0.55;
		}
	}
	@keyframes chipIn {
		from {
			opacity: 0;
			transform: translate(-50%, -50%) scale(1.25);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		svg,
		rect,
		span,
		.last svg {
			animation: none;
		}
	}
</style>
