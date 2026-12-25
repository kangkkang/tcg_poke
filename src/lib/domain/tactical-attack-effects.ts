import type { AttackBonusSpec } from './attack-effects';
import type { PlayerId } from './battle-engine';
import { createMonsterSlot } from './tactical-battle-engine';
import { listChargeTargets, type AttackChoices } from './tactical-choices';
import { applyEnterOrEvolveAbilities } from './tactical-effects';
import type { TacticalMatchState, TacticalMonsterSlot, TacticalPlayerState } from './tactical-types';

/** 고른 대상 말고 함께 피해를 받은 포켓몬 */
export interface TacticalExtraHit {
	owner: PlayerId;
	zone: 'front' | 'bench';
	slotIndex: number;
	damage: number;
}

export interface AttackEffectContext {
	match: TacticalMatchState;
	atkSide: TacticalPlayerState;
	defSide: TacticalPlayerState;
	attacker: TacticalMonsterSlot;
	defender: TacticalMonsterSlot;
	bonus: Readonly<AttackBonusSpec>;
	/** 동전 앞면 수 */
	heads: number;
	/** 화면에 띄우는 짧은 결과 */
	badges: string[];
	extraHits: TacticalExtraHit[];
	/** 사람이 고른 것. 없으면 스스로 정한다 */
	choices?: AttackChoices;
}

const hpLeft = (m: TacticalMonsterSlot) => (m.card.hp ?? 70) - m.damage;

/** 공격한 포켓몬을 뺀 자리들. 대기 자리가 먼저다 */
export function listOthers(side: TacticalPlayerState, except: TacticalMonsterSlot) {
	return (['bench', 'front'] as const).flatMap((zone) =>
		(zone === 'bench' ? side.bench : side.frontRow).flatMap((mon, slotIndex) =>
			mon && mon.instanceId !== except.instanceId ? [{ mon, zone, slotIndex }] : []
		)
	);
}

/** 대기 포켓몬이 있으면 그중에서, 없으면 출전 포켓몬 중에서 고른다 */
export function benchFirst<T extends { zone: 'front' | 'bench' }>(spots: T[]): T[] {
	const benched = spots.filter((s) => s.zone === 'bench');
	return benched.length > 0 ? benched : spots;
}

function randomIndex(length: number): number {
	return Math.floor(Math.random() * length);
}

/** 가장 비싼 기술을 쓰기까지 모자란 에너지 수 */
function missingEnergy(mon: TacticalMonsterSlot): number {
	const cost = Math.max(0, ...(mon.card.attacks ?? []).map((a) => a.cost.length));
	return cost - mon.attachedEnergies.length;
}

function pickCharged(targets: { mon: TacticalMonsterSlot }[], chosenId?: string) {
	const chosen = targets.find(({ mon }) => mon.instanceId === chosenId);
	return (chosen ?? targets.sort((a, b) => missingEnergy(b.mon) - missingEnergy(a.mon))[0])?.mon;
}

/** 비용을 치르고 남는 해당 속성 에너지 수 */
export function countSurplusEnergy(energies: string[], cost: string[], element: string): number {
	const own = energies.filter((e) => e === element).length;
	const ownCost = cost.filter((c) => c === element).length;
	const colorless = cost.filter((c) => c === 'Colorless').length;
	const others = energies.length - own - (cost.length - ownCost - colorless);
	return own - ownCost - Math.max(0, colorless - Math.max(0, others));
}

export function countNamedAllies(side: TacticalPlayerState, except: TacticalMonsterSlot, name: string) {
	return listOthers(side, except).filter(({ mon }) => !mon.faceDown && mon.card.name === name).length;
}

/** 기절을 확인하기 전에 적용하는 효과: 번지는 피해, 봉인, 에너지, 패 */
export function applyAttackEffects(ctx: AttackEffectContext) {
	const { match, atkSide, defSide, attacker, defender, bonus, heads, badges, extraHits, choices } = ctx;
	const nextTurn = match.turnNumber + 1;
	const evading = defender.evadeTurn === match.turnNumber;

	if (bonus.allySplash > 0) {
		const allies = benchFirst(listOthers(atkSide, attacker));
		const ally =
			allies.find(({ mon }) => mon.instanceId === choices?.splashId) ??
			allies.sort((a, b) => hpLeft(b.mon) - hpLeft(a.mon))[0];
		if (ally) {
			ally.mon.damage += bonus.allySplash;
			extraHits.push({ owner: atkSide.id, zone: ally.zone, slotIndex: ally.slotIndex, damage: bonus.allySplash });
		}
	}
	if (bonus.chargeEnergy) {
		const { element, to, perHead } = bonus.chargeEnergy;
		const amount = perHead ? heads : 1;
		for (let i = 0; i < amount; i += 1) {
			const receiver =
				to === 'self'
					? attacker
					: pickCharged(listChargeTargets(atkSide, attacker, element), choices?.chargeIds?.[i]);
			if (!receiver) {
				badges.push('붙일 포켓몬 없음');
				break;
			}
			receiver.attachedEnergies.push(element);
			if (i === amount - 1) badges.push(`에너지 +${amount}`);
		}
	}
	if (bonus.callToBench) {
		const emptyBench = atkSide.bench.findIndex((m) => m === null);
		const found = atkSide.deck.flatMap((c, i) => (c.name === bonus.callToBench ? [i] : []));
		if (emptyBench >= 0 && found.length > 0) {
			const [card] = atkSide.deck.splice(found[randomIndex(found.length)], 1);
			atkSide.bench[emptyBench] = createMonsterSlot(card, emptyBench, false, match.turnNumber);
			badges.push(`${card.name} 등장!`);
		} else {
			badges.push(emptyBench < 0 ? '대기 자리가 가득 참' : `덱에 ${bonus.callToBench} 없음`);
		}
	}
	if (bonus.lockEnemySupporter) {
		defSide.supporterLockTurn = nextTurn;
		badges.push('🚫 서포트 봉인!');
	}
	if (bonus.effectNeedsHead && heads === 0) return;

	if (bonus.evadeNextTurn) {
		attacker.evadeTurn = nextTurn;
		badges.push('💨 다음 차례 회피!');
	}
	for (let i = 0; i < bonus.trashEnemyHand && defSide.hand.length > 0; i += 1) {
		const [card] = defSide.hand.splice(randomIndex(defSide.hand.length), 1);
		defSide.discard.push(card);
		badges.push('🃏 패 1장 버림!');
	}
	if (evading) return;

	for (let i = 0; i < bonus.trashEnemyEnergy && defender.attachedEnergies.length > 0; i += 1) {
		defender.attachedEnergies.splice(randomIndex(defender.attachedEnergies.length), 1);
		defSide.trashedEnergy += 1;
		badges.push('에너지 1개 버림!');
	}
	if (bonus.lockEnemyAttack) {
		defender.attackLockTurn = nextTurn;
		badges.push('🚫 기술 봉인!');
	}
	if (bonus.lockEnemyRetreat) {
		defender.retreatLockTurn = nextTurn;
		badges.push('⛓️ 후퇴 봉인!');
	}
}

/** 고른 대기 포켓몬과, 고르지 않았으면 체력이 가장 많이 남은 포켓몬과 바꾼다. 바꿀 포켓몬이 없으면 null */
export function switchWithBench(
	match: TacticalMatchState,
	side: TacticalPlayerState,
	mon: TacticalMonsterSlot,
	chosenId?: string
) {
	const front = side.frontRow.findIndex((m) => m?.instanceId === mon.instanceId);
	const best = side.bench
		.flatMap((m, index) => (m ? [{ m, index }] : []))
		.sort(
			(a, b) =>
				Number(b.m.instanceId === chosenId) - Number(a.m.instanceId === chosenId) || hpLeft(b.m) - hpLeft(a.m)
		)[0];
	if (front < 0 || !best) return null;
	const leaving = side.frontRow[front]!;
	side.frontRow[front] = best.m;
	side.bench[best.index] = leaving;
	best.m.slotIndex = front;
	leaving.slotIndex = best.index;
	if (!best.m.enteredFront) {
		best.m.enteredFront = true;
		applyEnterOrEvolveAbilities(match, side.id, front, 'on-enter');
	}
	return best.m;
}

/** 기절을 확인한 뒤 살아남은 포켓몬의 자리를 옮긴다 */
export function applyAttackMoves(ctx: AttackEffectContext) {
	const { match, atkSide, defSide, attacker, defender, bonus, heads, badges, choices } = ctx;
	if (bonus.switchSelf) {
		const next = switchWithBench(match, atkSide, attacker, choices?.switchId);
		badges.push(next ? `↔ ${next.card.name} 출전!` : '바꿀 대기 포켓몬 없음');
	}
	if (defender.evadeTurn === match.turnNumber) return;
	if (bonus.switchEnemy) {
		const next = switchWithBench(match, defSide, defender, choices?.enemySwitchId);
		if (next) badges.push('↔ 상대 교체!');
	}
	if (bonus.returnEnemyToDeck && heads > 0) {
		const front = defSide.frontRow.findIndex((m) => m?.instanceId === defender.instanceId);
		if (front < 0) return;
		defSide.frontRow[front] = null;
		defSide.trashedEnergy += defender.attachedEnergies.length;
		for (const card of [...defender.evolvedFrom, defender.card]) {
			defSide.deck.splice(randomIndex(defSide.deck.length + 1), 0, card);
		}
		badges.push('🌀 덱으로 되돌림!');
	}
}

/** 지금 기술을 쓸 수 없으면 이유를 돌려준다 */
export function getAttackLockReason(mon: TacticalMonsterSlot, turnNumber: number): string | null {
	if (mon.status === 'paralyzed') return '마비 상태라 공격할 수 없습니다.';
	if (mon.status === 'asleep') return '잠듦 상태라 공격할 수 없습니다.';
	if (mon.attackLockTurn === turnNumber) return '상대 기술의 효과로 이번 차례에는 기술을 쓸 수 없습니다.';
	return null;
}
