<script lang="ts">
	import { untrack } from 'svelte';
	import { getHoloGrade } from '#lib/domain/holo-grade';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { AttackMotionVfxEvent, CardPlayVfxEvent } from './battle-vfx';
	import { BattleFxEngine, lowerFxQuality, type FxPoint } from './fx/fx-engine';
	import {
		ATTACK_FX_MS,
		ATTACK_HIT_MS,
		PLACEMENT_FX_MS,
		RANGED_LUNGE,
		TRAP_SET_FX_MS,
		getAttackFx,
		getAttackPower,
		getRiseShader,
		getTypeColors
	} from './fx/fx-presets';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		viewingPlayerId: PlayerId;
		/** GPU 이펙트를 쓸 수 있는지. 못 쓰면 단순한 충격 표시가 대신 나온다 */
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

	/** 화면을 보는 중에 GPU 연결이 끊기면 다시 시도하는 횟수 */
	const MAX_RESTARTS = 4;

	let canvas = $state<HTMLCanvasElement | null>(null);
	let generation = $state(0);
	let restarts = 0;
	let engine: BattleFxEngine | null = null;
	let lastAttackId = '';
	let lastCardId = '';

	// 휴대폰은 앱을 오가거나 메모리가 모자라면 GPU 연결을 끊는다. 끊기면 캔버스를 새로 만들어 잇는다
	$effect(() => {
		const el = canvas;
		if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return untrack(() => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const restart = () => {
				if (document.hidden) return;
				document.removeEventListener('visibilitychange', restart);
				timer = setTimeout(() => (generation += 1), 250);
			};
			const reconnect = () => {
				if (restarts >= MAX_RESTARTS) return;
				if (document.hidden) {
					document.addEventListener('visibilitychange', restart);
				} else {
					restarts += 1;
					restart();
				}
			};
			const onLost = () => {
				ready = false;
				if (!document.hidden) lowerFxQuality();
				reconnect();
			};
			engine = BattleFxEngine.create(el);
			ready = engine !== null;
			if (!ready && generation > 0) reconnect();
			el.addEventListener('webglcontextlost', onLost);
			return () => {
				clearTimeout(timer);
				document.removeEventListener('visibilitychange', restart);
				el.removeEventListener('webglcontextlost', onLost);
				engine?.destroy();
				engine = null;
				ready = false;
			};
		});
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
		if (!event || event.id === lastAttackId) return;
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
					? 'trap-set'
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
				durationMs: event.kind === 'trap-set' ? TRAP_SET_FX_MS : PLACEMENT_FX_MS,
				power: event.kind === 'trap-set' ? zone.height / zone.width : 1,
				...getTypeColors(event.element)
			});
		});
	});
</script>

{#key generation}
	<canvas bind:this={canvas} class="battle-fx" aria-hidden="true"></canvas>
{/key}

<style>
	.battle-fx {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
