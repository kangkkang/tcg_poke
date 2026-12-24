<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { getHoloGrade } from '#lib/domain/holo-grade';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { AttackMotionVfxEvent, CardPlayVfxEvent } from './battle-vfx';
	import { BattleFxEngine, type FxPoint } from './fx/fx-engine';
	import {
		ATTACK_FX_MS,
		ATTACK_HIT_MS,
		PLACEMENT_FX_MS,
		RANGED_LUNGE,
		getAttackFx,
		getAttackPower,
		getRiseShader,
		getTypeColors
	} from './fx/fx-presets';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		viewingPlayerId: PlayerId;
		/** GPU 이펙트를 쓸 수 있는지. 못 쓰면 기존 연출이 대신 나온다 */
		ready: boolean;
		/** 맞는 포켓몬의 위치. 피해 숫자를 그 자리에 띄운다 */
		hitPoint: FxPoint | null;
	}

	let {
		cardVfx,
		attackVfx,
		viewingPlayerId,
		ready = $bindable(),
		hitPoint = $bindable()
	}: Props = $props();

	/** 셰이더를 만들 때 기준으로 삼은 존 너비 대비 좌표 1의 길이 */
	const ATTACK_UNIT = 1.22;
	const PLACEMENT_UNIT = 1.263;

	let canvas = $state<HTMLCanvasElement | null>(null);
	let engine: BattleFxEngine | null = null;
	let lastAttackId = '';
	let lastCardId = '';

	onMount(() => {
		if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const el = canvas;
		engine = BattleFxEngine.create(el);
		ready = engine !== null;
		const onLost = () => (ready = false);
		el.addEventListener('webglcontextlost', onLost);
		return () => {
			el.removeEventListener('webglcontextlost', onLost);
			engine?.destroy();
			engine = null;
			ready = false;
		};
	});

	function findZone(instanceId: string | undefined, fallback: string) {
		const shell = canvas?.closest('.tac-mobile-shell, .tac-pc-arena');
		const zone =
			(instanceId ? shell?.querySelector(`[data-mon-id="${instanceId}"]`) : null) ??
			shell?.querySelector(fallback);
		if (!zone || !canvas) return null;
		const base = canvas.getBoundingClientRect();
		const rect = zone.getBoundingClientRect();
		return {
			x: rect.left - base.left + rect.width / 2,
			top: rect.top - base.top,
			width: rect.width,
			height: rect.height
		};
	}

	$effect(() => {
		const event = attackVfx;
		if (!event || !ready || event.id === lastAttackId) return;
		lastAttackId = event.id;
		untrack(() => {
			const mine = event.attacker === viewingPlayerId;
			const own = '.tslot.front:not(.opp)[data-mon-id]';
			const other = '.tslot.front.opp[data-mon-id]';
			const from = findZone(event.attackerInstanceId, mine ? own : other);
			const to = findZone(event.defenderInstanceId, mine ? other : own);
			if (!from || !to) return;
			const fx = getAttackFx(event.element);
			const start = { x: from.x, y: from.top + from.height * 0.28 };
			const center = { x: to.x, y: to.top + to.height * 0.36 };
			const step = fx.ranged ? RANGED_LUNGE : 0;
			// 피해 숫자가 화면 끝에서 잘리지 않게 한다
			const width = canvas?.clientWidth ?? 0;
			const margin = Math.min(84, width / 2);
			hitPoint = {
				x: Math.min(width - margin, Math.max(margin, to.x)),
				y: to.top + to.height * 0.6
			};
			engine?.play({
				shader: fx.shader,
				center,
				from: {
					x: start.x + (center.x - start.x) * step,
					y: start.y + (center.y - start.y) * step
				},
				unit: to.width * ATTACK_UNIT,
				durationMs: ATTACK_FX_MS,
				hitMs: ATTACK_HIT_MS,
				power: getAttackPower(event.damage, event.isKo),
				color1: fx.color1,
				color2: fx.color2
			});
		});
	});

	$effect(() => {
		const event = cardVfx;
		if (!event || !ready || event.id === lastCardId) return;
		if (!['basic-summon', 'trap-set', 'energy-attach'].includes(event.kind)) return;
		lastCardId = event.id;
		untrack(() => {
			const mine = event.actor === viewingPlayerId;
			const zone = findZone(
				event.targetInstanceId,
				mine ? '.tslot.front:not(.opp)[data-mon-id]' : '.tslot.front.opp[data-mon-id]'
			);
			if (!zone || !canvas) return;
			const grade = getHoloGrade(event.card);
			const shader =
				event.kind === 'trap-set'
					? 'trap-seal'
					: event.kind === 'energy-attach'
						? 'energy'
						: grade === 'gold' || grade === 'prism'
							? getRiseShader(event.element)
							: 'assemble';
			engine?.play({
				shader,
				center: { x: zone.x, y: zone.top + zone.height * 0.5 },
				from: { x: canvas.clientWidth / 2, y: mine ? canvas.clientHeight * 0.9 : 0 },
				unit: zone.width * PLACEMENT_UNIT,
				origin: { x: 0, y: -0.18 },
				durationMs: PLACEMENT_FX_MS,
				...getTypeColors(event.element)
			});
		});
	});
</script>

<canvas bind:this={canvas} class="battle-fx" aria-hidden="true"></canvas>

<style>
	.battle-fx {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
