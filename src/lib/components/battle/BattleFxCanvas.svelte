<script lang="ts">
	import { untrack } from 'svelte';
	import { getHoloGrade } from '#lib/domain/holo-grade';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TacticalSpot } from '#lib/domain/tactical-choices';
	import type { AttackMotionVfxEvent, CardPlayVfxEvent, TrapStage } from './battle-vfx';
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
	import { getTrainerFx } from './fx/trainer-presets';
	import { TRAP_FX, getTrapEffectMs } from './fx/trap-presets';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		trapStage: TrapStage | null;
		viewingPlayerId: PlayerId;
		/** GPU 이펙트를 쓸 수 있는지. 못 쓰면 단순한 충격 표시가 대신 나온다 */
		ready: boolean;
		/** 맞는 포켓몬의 위치. 피해 숫자를 그 자리에 띄운다 */
		hitPoint: FxPoint | null;
		/** 함께 맞은 포켓몬의 위치와 피해 */
		extraHits: (FxPoint & { damage: number })[];
		/** 함정 효과를 받는 자리들 */
		trapPoints: FxPoint[];
		/** 함정이 준 피해와 숫자를 띄울 자리 */
		trapHits: (FxPoint & { damage: number })[];
		/** 서포트나 아이템의 숫자를 띄울 자리 */
		trainerPoints: FxPoint[];
		/** 두 덱에 있는 서포트와 아이템. 처음 쓸 때 멈칫하지 않게 미리 준비한다 */
		trainerNames: string;
	}

	let {
		cardVfx,
		attackVfx,
		trapStage,
		viewingPlayerId,
		ready = $bindable(),
		hitPoint = $bindable(),
		extraHits = $bindable(),
		trapPoints = $bindable(),
		trapHits = $bindable(),
		trainerPoints = $bindable(),
		trainerNames
	}: Props = $props();

	/** 셰이더를 만들 때 기준으로 삼은 존 너비 대비 좌표 1의 길이 */
	const ATTACK_UNIT = 1.22;
	const PLACEMENT_UNIT = 1.263;
	const FOSSIL_FX_MS = 1100;

	/** 화면을 보는 중에 GPU 연결이 끊기면 다시 시도하는 횟수 */
	const MAX_RESTARTS = 4;

	let canvas = $state<HTMLCanvasElement | null>(null);
	let generation = $state(0);
	let restarts = 0;
	let engine: BattleFxEngine | null = null;
	let lastAttackId = '';
	let lastCardId = '';
	let lastTrapId = '';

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
		const shell = canvas?.closest('.tac-table');
		const zone =
			(instanceId ? shell?.querySelector(`[data-mon-id="${instanceId}"]`) : null) ??
			shell?.querySelector(fallback) ??
			// 빈 판에서 시연할 때
			shell?.querySelector(fallback.replace('[data-mon-id]', ''));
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
			// 세로 화면에서는 상대 대기 자리와 기술 이름표가 같은 높이라 숫자를 이름표 아래에 띄운다
			const height = canvas?.clientHeight ?? 0;
			const minY = height > width ? height * 0.08 + 88 : 0;
			hitPoint = {
				x: Math.min(width - margin, Math.max(margin, to.x)),
				y: Math.max(minY, to.top + to.height * 0.6)
			};
			if (event.selfOnly) {
				engine?.play({
					shader: 'energy',
					center: { x: to.x, y: to.top + to.height * 0.5 },
					from: { x: to.x, y: to.top + to.height * 1.6 },
					unit: to.width * PLACEMENT_UNIT,
					origin: { x: 0, y: -0.18 },
					durationMs: PLACEMENT_FX_MS,
					...getTypeColors(event.element)
				});
				return;
			}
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

	// 함께 맞은 포켓몬은 피해가 정해진 뒤에 알 수 있다
	$effect(() => {
		const hits = attackVfx?.phase === 'impact' ? (attackVfx.extraHits ?? []) : [];
		extraHits = hits.flatMap(({ owner, zone: row, slotIndex, damage }) => {
			const side = owner === viewingPlayerId ? 'me' : 'opp';
			const zone = findZone(undefined, `[data-slot="${side}-${row}-${slotIndex}"]`);
			return zone ? { x: zone.x, y: zone.top + zone.height * 0.6, damage } : [];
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
			const isFossil = Boolean((event.card as Partial<TacticalCard>).tactical?.fossil);
			if (isFossil && event.kind === 'basic-summon') {
				engine?.play({
					shader: 'item-fossil',
					center: { x: zone.x, y: zone.top + zone.height * 0.5 },
					unit: zone.width * PLACEMENT_UNIT,
					durationMs: FOSSIL_FX_MS,
					reach: 2,
					power: FOSSIL_FX_MS / 1000
				});
				return;
			}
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

	$effect(() => {
		if (!ready || !trainerNames) return;
		const shaders = [...new Set(trainerNames.split(',').map((name) => getTrainerFx(name).shader))];
		const timer = setInterval(() => {
			const next = shaders.shift();
			if (next) engine?.prepare(next);
			else clearInterval(timer);
		}, 260);
		return () => clearInterval(timer);
	});

	// 서포트와 아이템: 효과를 받은 포켓몬, 출전 존 전체, 덱 위 중 한 곳에서 재생한다
	$effect(() => {
		const event = cardVfx;
		const play = event?.trainer;
		if (!event || !play || event.id === lastCardId) return;
		lastCardId = event.id;
		untrack(() => {
			if (!canvas) return;
			const side = play.owner === viewingPlayerId ? 'me' : 'opp';
			const spotZone = (spot: TacticalSpot) =>
				findZone(
					undefined,
					`[data-slot="${spot.owner === viewingPlayerId ? 'me' : 'opp'}-${spot.zone}-${spot.slotIndex}"]`
				);
			type Zone = NonNullable<ReturnType<typeof findZone>>;
			const middle = (z: Zone) => ({ x: z.x, y: z.top + z.height * 0.5 });
			const targets = play.targets.flatMap((spot) => spotZone(spot) ?? []);
			trainerPoints = targets.map((z) => ({ x: z.x, y: z.top + z.height * 0.42 }));

			const fx = getTrainerFx(play.cardName);
			const shared = {
				shader: fx.shader,
				durationMs: event.durationMs ?? 1200,
				reach: 2.4,
				power: (event.durationMs ?? 1200) / 1000
			};
			if (fx.at === 'deck') {
				const deck = findZone(undefined, `[data-deck="${side}"]`);
				if (!deck) return;
				const unit = Math.max(deck.width * 1.9, 88);
				const margin = unit * 0.46;
				const x = Math.min(canvas.clientWidth - margin, Math.max(margin, deck.x));
				engine?.play({ ...shared, unit, center: { x, y: middle(deck).y } });
				return;
			}
			if (fx.at === 'row') {
				const [first, last] = [0, 2].map((slotIndex) =>
					spotZone({ owner: play.owner, zone: 'front', slotIndex })
				);
				if (!first || !last) return;
				const width = last.x - first.x + first.width;
				engine?.play({
					...shared,
					unit: width * 0.54,
					center: { x: (first.x + last.x) / 2, y: middle(first).y }
				});
				return;
			}
			const target = targets[0];
			if (!target) return;
			const from =
				fx.link === 'hand'
					? [findZone(undefined, `[data-hand="${side}"]`)]
					: fx.link === 'source'
						? play.sources.map(spotZone)
						: [];
			const starts = from.flatMap((z) => (z ? [middle(z)] : []));
			for (const start of starts.length > 0 ? starts : [undefined]) {
				engine?.play({
					...shared,
					center: middle(target),
					from: start,
					unit: target.width * PLACEMENT_UNIT
				});
			}
		});
	});

	// 함정: 열리는 동안 셰이더를 준비하고, 효과 단계에서 대상 위에 재생한다
	$effect(() => {
		const stage = trapStage;
		const trapId = stage?.activation.card.tactical.trapId;
		if (!stage || !trapId) return;
		untrack(() => {
			const spec = TRAP_FX[trapId];
			if (stage.phase === 'open') {
				engine?.prepare(spec.shader);
				return;
			}
			if (stage.activation.id === lastTrapId) return;
			lastTrapId = stage.activation.id;
			const zones = stage.activation.targets.flatMap((t) => {
				const side = t.owner === viewingPlayerId ? 'me' : 'opp';
				const zone = findZone(undefined, `[data-slot="${side}-${t.zone}-${t.slotIndex}"]`);
				return zone ? [{ ...zone, front: t.zone === 'front', damage: t.damage ?? 0 }] : [];
			});
			trapHits = zones.flatMap((z) =>
				z.damage > 0 ? { x: z.x, y: z.top + z.height * 0.6, damage: z.damage } : []
			);
			if (zones.length === 0 || !canvas) return;
			const durationMs = getTrapEffectMs(stage.activation.card.tactical.trapTier);
			const centers = zones.map((z) => ({ x: z.x, y: z.top + z.height * (z.front ? 0.38 : 0.5) }));
			trapPoints = spec.each ? centers : centers.slice(0, 1);
			const shared = {
				x: canvas.clientWidth / 2,
				y: centers.reduce((sum, c) => sum + c.y, 0) / centers.length + zones[0].height
			};
			trapPoints.forEach((center, i) => {
				engine?.play({
					shader: spec.shader,
					center: spec.wide ? { x: (canvas?.clientWidth ?? 0) / 2, y: center.y } : center,
					from: spec.each ? shared : spec.link ? (centers[1] ?? center) : undefined,
					unit: (spec.wide ? (canvas?.clientWidth ?? 0) : zones[i].width) * spec.size,
					durationMs,
					reach: 2.6,
					// 함정 셰이더는 전체 길이(초)를 받아 스스로 진행 정도를 정한다
					power: durationMs / 1000
				});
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
