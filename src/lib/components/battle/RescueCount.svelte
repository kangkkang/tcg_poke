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

<div class="rescue" class:last={turnsLeft === 1} class:mine role="status">
	{#key turnsLeft}<b>{turnsLeft}</b>{/key}
	<span>{text}</span>
</div>

<style>
	.rescue {
		--tone: #fbbf24;
		position: absolute;
		inset: 50% 0 auto;
		z-index: 6;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.8rem;
		padding: 0.5rem 1rem;
		transform: translateY(-50%);
		background: linear-gradient(90deg, transparent, rgba(9, 14, 28, 0.94) 14% 86%, transparent);
		color: #f8fafc;
		pointer-events: none;
	}
	.last {
		--tone: #f87171;
	}
	b {
		color: var(--tone);
		font-size: 2.6rem;
		font-weight: 900;
		line-height: 1;
		text-shadow: 0 0 18px var(--tone);
		animation: countIn 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.mine b {
		font-size: 4rem;
	}
	span {
		font-size: 1rem;
		font-weight: 800;
		word-break: keep-all;
	}
	.mine span {
		font-size: 1.12rem;
	}
	.last b {
		animation: lastBlink 0.9s ease-in-out infinite alternate;
	}
	:global(.calm) .last b {
		animation-play-state: paused;
	}
	@container (max-height: 520px) {
		.mine b {
			font-size: 2.4rem;
		}
		.mine span {
			font-size: 0.9rem;
		}
		.rescue {
			gap: 0.5rem;
			padding-inline: 0.3rem;
		}
	}
	@keyframes countIn {
		from {
			opacity: 0;
			transform: scale(2.4);
		}
	}
	@keyframes lastBlink {
		to {
			opacity: 0.35;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		b,
		.last b {
			animation: none;
		}
	}
</style>
