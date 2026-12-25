import { parseAttackBonusSpec } from './attack-effects';
import { canPayAttackCost } from './battle-engine';
import { getAttackLockReason } from './tactical-attack-effects';
import { getMonsterAt, listChargeTargets, type AttackChoices, type TacticalSpot } from './tactical-choices';
import { getBaseDamage, isAttackLockedByOverheat, previewTacticalDamage } from './tactical-combat';
import { getTacticalOpponent, getTacticalPlayer } from './tactical-effects';
import type { TacticalMatchState, TacticalMonsterSlot } from './tactical-types';

/** 이 자리를 누르면 일어날 일 */
export interface AimOption {
	spot: TacticalSpot;
	/** 화살표가 가리키는 자리에 적는 글 */
	label: string;
	/** 나머지 자리에 적는 짧은 글 */
	short: string;
	hitWeakness: boolean;
	/** 클수록 먼저 가리킨다 */
	score: number;
}

const activeSide = (match: TacticalMatchState) => getTacticalPlayer(match, match.activePlayer);
const hpLeft = (mon: TacticalMonsterSlot) => Math.max(0, (mon.card.hp ?? 70) - mon.damage);
const isFirstTurn = (match: TacticalMatchState) =>
	match.turnNumber === 1 && match.activePlayer === match.firstPlayer;

/** 이 기술을 지금 쓸 수 없으면 이유 */
export function getAttackBlockReason(
	match: TacticalMatchState,
	mon: TacticalMonsterSlot,
	attackIndex: number
): string | undefined {
	const cost = mon.card.attacks?.[attackIndex]?.cost ?? [];
	if (getTacticalPlayer(match, match.activePlayer).attackedThisTurn) return '공격은 한 턴에 1번만 할 수 있습니다.';
	if (isFirstTurn(match)) return '먼저 시작한 첫 턴에는 공격할 수 없습니다.';
	const locked = getAttackLockReason(mon, match.turnNumber);
	if (locked) return locked;
	if (isAttackLockedByOverheat(mon, attackIndex, match.turnNumber)) {
		return '이번 턴에는 쓸 수 없는 기술입니다. (예열)';
	}
	return canPayAttackCost(mon.attachedEnergies, cost) ? undefined : '에너지가 부족합니다.';
}

function countMissingEnergy(attached: string[], cost: string[]): number {
	const pool = [...attached];
	let missing = 0;
	for (const type of cost.filter((c) => c !== 'Colorless')) {
		const index = pool.indexOf(type);
		if (index < 0) missing += 1;
		else pool.splice(index, 1);
	}
	const colorless = cost.filter((c) => c === 'Colorless').length;
	return missing + Math.max(0, colorless - pool.length);
}

/** 출전 포켓몬 위에 적는 공격 준비 상태. 적을 것이 없으면 null */
export function getReadiness(
	match: TacticalMatchState,
	mon: TacticalMonsterSlot | null
): { ready: boolean; label: string } | null {
	const attacks = mon?.card.attacks ?? [];
	if (!mon || mon.faceDown || attacks.length === 0) return null;
	// 공격을 마친 뒤에는 턴 종료 버튼만 남기고 표시를 지운다
	if (getTacticalPlayer(match, match.activePlayer).attackedThisTurn) return null;
	if (isFirstTurn(match)) return { ready: false, label: '첫 턴 공격 불가' };
	if (attacks.some((_, i) => !getAttackBlockReason(match, mon, i))) {
		const hasTarget = getTacticalOpponent(match, match.activePlayer).frontRow.some(Boolean);
		return hasTarget ? { ready: true, label: '공격 가능' } : { ready: false, label: '상대 없음' };
	}
	const missing = Math.min(...attacks.map((a) => countMissingEnergy(mon.attachedEnergies, a.cost)));
	if (getAttackLockReason(mon, match.turnNumber) || missing === 0) {
		return { ready: false, label: '공격 불가' };
	}
	return { ready: false, label: `에너지 ${missing}개 더` };
}

/** 이 기술로 누를 수 있는 자리와 결과. 가장 좋은 자리가 앞에 온다 */
export function getAimOptions(
	match: TacticalMatchState,
	attackerSlot: number,
	attackIndex: number
): AimOption[] {
	const side = activeSide(match);
	const opponent = getTacticalOpponent(match, side.id);
	const attacker = side.frontRow[attackerSlot];
	const attack = attacker?.card.attacks?.[attackIndex];
	if (!attacker || !attack || !opponent.frontRow.some(Boolean)) return [];
	const bonus = parseAttackBonusSpec(attack.text, attack.damage);

	const use = (spot: TacticalSpot): AimOption => ({
		spot,
		label: '눌러서 사용',
		short: '',
		hitWeakness: false,
		// 상대에게 쓸 기술이 없을 때만 먼저 고른다
		score: -2
	});
	// 내 쪽에만 효과가 있는 기술은 상대가 아니라 내 포켓몬을 누른다
	if (getBaseDamage(attack) === 0 && (bonus.chargeEnergy || bonus.callToBench || bonus.switchSelf)) {
		const own: TacticalSpot[] = bonus.switchSelf
			? side.bench.flatMap((m, slotIndex) => (m ? [{ owner: side.id, zone: 'bench', slotIndex }] : []))
			: bonus.chargeEnergy?.to === 'ally' && !bonus.chargeEnergy.perHead
				? listChargeTargets(side, attacker, bonus.chargeEnergy.element).map(({ zone, slotIndex }) => ({
						owner: side.id,
						zone,
						slotIndex
					}))
				: [];
		return (own.length > 0
			? own
			: [{ owner: side.id, zone: 'front' as const, slotIndex: attackerSlot }]
		).map(use);
	}

	const spots = (zone: 'front' | 'bench'): TacticalSpot[] =>
		(zone === 'bench' ? opponent.bench : opponent.frontRow).flatMap((m, slotIndex) =>
			m ? [{ owner: opponent.id, zone, slotIndex }] : []
		);
	const benched = bonus.snipe ? spots('bench') : [];
	const reachable =
		bonus.snipe === 'bench' && benched.length > 0 ? benched : [...spots('front'), ...benched];
	const flips = bonus.coinFlips;
	const coinDecides =
		bonus.failOnTails ||
		Boolean(flips && (flips.replaceBase || flips.damagePerHead > 0 || flips.bonusOnHead > 0));

	return reachable
		.map((spot): AimOption => {
			const mon = getMonsterAt(match, spot)!;
			if (mon.faceDown) {
				return { spot, label: '뒷면이라 알 수 없음', short: '?', hitWeakness: false, score: -1 };
			}
			const { total, hitWeakness } =
				spot.zone === 'bench'
					? {
							total: mon.evadeTurn === match.turnNumber ? 0 : getBaseDamage(attack),
							hitWeakness: false
						}
					: previewTacticalDamage(
							match,
							side,
							attacker,
							mon,
							attack.damage,
							attack.text,
							attack.cost
						);
			const base = { spot, hitWeakness, score: total };
			if (bonus.copyAttack) return { ...base, label: '복사할 기술 고르기', short: '' };
			if (coinDecides) return { ...base, label: '동전에 따라 달라짐', short: '동전' };
			if (bonus.randomHits > 0) return { ...base, label: '무작위로 맞음', short: '무작위' };
			if (total === 0) {
				const none = getBaseDamage(attack) > 0 ? '피해 없음' : '효과만';
				return { ...base, label: none, short: none };
			}
			const left = hpLeft(mon) - total;
			if (left > 0) return { ...base, label: `-${total} · ${left} 남음`, short: `-${total}` };
			// 프라이즈를 2장 주는 ex를 먼저 쓰러뜨린다
			const prize = mon.card.subtypes.includes('ex') || mon.card.name.endsWith(' ex') ? 2 : 1;
			return { ...base, label: `-${total} · 기절!`, short: '기절!', score: 1000 * prize + total };
		})
		.sort((a, b) => b.score - a.score);
}

/** 포켓몬을 눌렀을 때 미리 골라 둘 기술. 쓸 수 있는 가장 센 기술이고, 없으면 null */
export function pickAttackToAim(match: TacticalMatchState, attackerSlot: number): number | null {
	const mon = activeSide(match).frontRow[attackerSlot];
	const usable = (mon?.card.attacks ?? []).flatMap((_, index) => {
		if (!mon || getAttackBlockReason(match, mon, index)) return [];
		return [{ index, score: getAimOptions(match, attackerSlot, index)[0]?.score ?? -3 }];
	});
	return usable.sort((a, b) => b.score - a.score || b.index - a.index)[0]?.index ?? null;
}

/** 누른 자리를 공격할 상대와 미리 고른 것으로 바꾼다 */
export function resolveAim(
	match: TacticalMatchState,
	attackerSlot: number,
	attackIndex: number,
	spot: TacticalSpot
): { targetSlot: number; choices: AttackChoices } {
	const side = activeSide(match);
	const attack = side.frontRow[attackerSlot]?.card.attacks?.[attackIndex];
	const bonus = parseAttackBonusSpec(attack?.text, attack?.damage);
	const id = getMonsterAt(match, spot)?.instanceId;
	const front = getTacticalOpponent(match, side.id).frontRow.findIndex(Boolean);
	if (spot.owner !== side.id) {
		return {
			targetSlot: spot.zone === 'front' ? spot.slotIndex : front,
			choices: bonus.snipe ? { snipeId: id } : {}
		};
	}
	const isSelf = spot.zone === 'front' && spot.slotIndex === attackerSlot;
	if (isSelf || !id) return { targetSlot: front, choices: {} };
	return { targetSlot: front, choices: bonus.switchSelf ? { switchId: id } : { chargeIds: [id] } };
}

export interface AiAttack {
	attackerSlotIndex: number;
	attackIndex: number;
	targetSlotIndex: number;
	choices: AttackChoices;
}

/** AI가 할 공격. 화살표와 같은 기준으로 가장 좋은 것을 고른다 */
export function chooseTacticalAiAttack(match: TacticalMatchState): AiAttack | null {
	const plans = activeSide(match).frontRow.flatMap((mon, attackerSlotIndex) => {
		if (!mon || mon.faceDown) return [];
		const attackIndex = pickAttackToAim(match, attackerSlotIndex);
		if (attackIndex === null) return [];
		const best = getAimOptions(match, attackerSlotIndex, attackIndex)[0];
		return best ? [{ attackerSlotIndex, attackIndex, best }] : [];
	});
	const plan = plans.sort((a, b) => b.best.score - a.best.score)[0];
	if (!plan) return null;
	const { attackerSlotIndex, attackIndex, best } = plan;
	const { targetSlot, choices } = resolveAim(match, attackerSlotIndex, attackIndex, best.spot);
	return {
		attackerSlotIndex,
		attackIndex,
		targetSlotIndex: targetSlot,
		// 내 포켓몬을 고르는 효과는 규칙의 자동 기준(체력, 모자란 에너지)에 맡긴다
		choices: best.spot.owner === match.activePlayer ? {} : choices
	};
}
