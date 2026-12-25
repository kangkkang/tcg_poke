import { getActiveAbilitySpecs } from './ability-effects';
import {
	parseAttackBonusSpec,
	resolveResonanceEffect,
	rollCoinFlips,
	type AttackBonusSpec,
	type ResonanceTriggerResult
} from './attack-effects';
import { canPayAttackCost, isBasicPokemon, type PlayerId } from './battle-engine';
import {
	attachTacticalEnergy,
	deployFromBench,
	manualFlipMonster,
	placeOnBench,
	retreatTacticalMonster,
	getTrainerBlockReason,
	playTacticalFieldOrSupporter,
	setTacticalTrap,
	summonTacticalMonster
} from './tactical-battle-engine';
import {
	applyAttackEffects,
	applyAttackMoves,
	countNamedAllies,
	countSurplusEnergy,
	getAttackLockReason,
	type TacticalExtraHit
} from './tactical-attack-effects';
import type { AttackChoices } from './tactical-choices';
import type { FieldEffectId, TacticalCard } from './tactical-catalog';
import {
	CONDITION_KO_META,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	countDownRescue,
	resolveTacticalVictoryCheck,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import { resolveTrapSlot, type TrapResolutionOutcome } from './tactical-trap-effects';
import {
	canActivateTrapNow,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState
} from './tactical-types';

let chainSeq = 1;

/** 기술의 기본 피해. 피해 칸이 비어 있으면 설명글에 적힌 피해를 쓴다 */
export function getBaseDamage(attack?: { damage?: string; text?: string }): number {
	const printed = Number.parseInt((attack?.damage ?? '').replace(/[^0-9]/g, ''), 10);
	return printed || parseAttackBonusSpec(attack?.text, attack?.damage).textDamage;
}

export function computeTacticalAuraAttackBoost(
	side: TacticalPlayerState,
	attackerElem: string,
	attackCostLen = 99
): number {
	let boost = 0;
	const seenNames = new Set<string>();
	for (const slot of side.frontRow) {
		if (!slot || slot.faceDown) continue;
		for (const spec of getActiveAbilitySpecs(slot.card)) {
			if (spec.kind !== 'aura' || seenNames.has(spec.name)) continue;
			let applied = false;
			if (spec.auraAllyDamageBoost) {
				if (!spec.auraAllyDamageBoost.element || spec.auraAllyDamageBoost.element === attackerElem) {
					boost += spec.auraAllyDamageBoost.amount;
					applied = true;
				}
			}
			if (spec.auraQuickMoveBoost && attackCostLen <= 1) {
				boost += spec.auraQuickMoveBoost;
				applied = true;
			}
			if (applied) {
				seenNames.add(spec.name);
			}
		}
	}
	return boost;
}

export function computeTacticalAuraSelfShield(defender: TacticalMonsterSlot | null): number {
	if (!defender || defender.faceDown) return 0;
	let shield = 0;
	const seenNames = new Set<string>();
	for (const spec of getActiveAbilitySpecs(defender.card)) {
		if (spec.kind === 'aura' && spec.auraSelfShield && !seenNames.has(spec.name)) {
			shield += spec.auraSelfShield;
			seenNames.add(spec.name);
		}
	}
	return shield;
}

function countMatchingFrontAllies(
	side: TacticalPlayerState,
	elementFilter?: string
): number {
	// 공식 '벤치의 [속성] 포켓몬 수 × 30'(최대 3마리=90)과 택티컬 3전열(최대 3슬롯=90)이 정확히 1:1 등가가 되도록 앞면 전열 개체수 집계
	let count = 0;
	side.frontRow.forEach((slot, idx) => {
		if (!slot || slot.faceDown) return;
		if (!elementFilter || slot.card.types?.includes(elementFilter)) {
			count += 1;
		}
	});
	return count;
}

/** 체육관이 피해를 올려 주는 속성 */
const FIELD_BOOST_ELEMENT: Partial<Record<FieldEffectId, string>> = {
	'field-volcano': 'Fire',
	'field-abyss': 'Water',
	'field-cyber': 'Lightning',
	'field-astral': 'Psychic',
	'field-emerald': 'Grass'
};

/** 체육관과 지형 공명으로 더해지는 피해. 공명까지 합친 상한은 20이다 */
function getTerrainBonus(
	match: TacticalMatchState,
	element: string,
	resonance: ResonanceTriggerResult,
	hasOtherEnemy: boolean
): number {
	const fieldId = match.sharedField?.card.tactical.fieldId;
	const field = fieldId && FIELD_BOOST_ELEMENT[fieldId] === element ? 15 : 0;
	if (!resonance.active) return field;
	const lonely = resonance.splashDamage > 0 && !hasOtherEnemy ? 5 : 0;
	return Math.min(20, field + resonance.bonusDamage) + lonely;
}

export function isAttackLockedByOverheat(
	mon: TacticalMonsterSlot,
	attackIndex: number,
	turnNumber: number
): boolean {
	if (mon.overheatUntilTurn < turnNumber) return false;
	const totalAttacks = mon.card.attacks?.length ?? 1;
	if (totalAttacks > 1 && attackIndex > 0) return true;
	return getBaseDamage(mon.card.attacks?.[attackIndex]) >= 40;
}

/** 남는 에너지, 독, 이름이 같은 동료처럼 동전 없이 정해지는 추가 피해 */
function getConditionalDamage(
	attackerSide: TacticalPlayerState,
	attacker: TacticalMonsterSlot,
	defender: TacticalMonsterSlot | null,
	bonus: Readonly<AttackBonusSpec>,
	cost: string[]
): number {
	let extra = 0;
	const surplus = bonus.surplusEnergyBonus;
	if (surplus && countSurplusEnergy(attacker.attachedEnergies, cost, surplus.element) >= surplus.count) {
		extra += surplus.damage;
	}
	if (defender && !defender.faceDown && defender.status === 'poisoned') extra += bonus.poisonedTargetBonus;
	if (bonus.namedAllyBonus) {
		extra +=
			countNamedAllies(attackerSide, attacker, bonus.namedAllyBonus.name) * bonus.namedAllyBonus.damage;
	}
	return extra;
}

/** 상대 포켓몬들의 기술 중 에너지가 되는 가장 센 기술. 복사하는 기술은 다시 복사하지 않는다 */
function pickCopiedAttack(attacker: TacticalMonsterSlot, opponent: TacticalPlayerState) {
	return [...opponent.frontRow, ...opponent.bench]
		.flatMap((mon) => (mon && !mon.faceDown ? (mon.card.attacks ?? []) : []))
		.filter(
			(a) =>
				canPayAttackCost(attacker.attachedEnergies, a.cost) &&
				!parseAttackBonusSpec(a.text, a.damage).copyAttack
		)
		.sort((a, b) => getBaseDamage(b) - getBaseDamage(a))[0];
}

export function previewTacticalDamage(
	match: TacticalMatchState,
	attackerSide: TacticalPlayerState,
	attacker: TacticalMonsterSlot,
	defender: TacticalMonsterSlot | null,
	rawDamage?: string,
	attackText?: string,
	attackCost: string[] = ['Colorless']
): { total: number; hitWeakness: boolean } {
	const rawBase = getBaseDamage({ damage: rawDamage, text: attackText });
	const bonus = parseAttackBonusSpec(attackText, rawDamage);
	if (bonus.copyAttack) {
		const copied = pickCopiedAttack(attacker, getTacticalOpponent(match, attackerSide.id));
		if (!copied) return { total: 0, hitWeakness: false };
		return previewTacticalDamage(match, attackerSide, attacker, defender, copied.damage, copied.text, copied.cost);
	}
	const attackCostLen = attackCost.length;
	const atkElem = attacker.card.types?.[0] ?? 'Colorless';

	let coreDmg = rawBase;
	if (bonus.randomHits) {
		// 몇 번 맞을지 알 수 없으므로 고르게 나뉜다고 보고 계산한다
		const targets = getTacticalOpponent(match, attackerSide.id).frontRow.filter(Boolean).length;
		coreDmg = Math.round(bonus.randomHits / Math.max(1, targets)) * rawBase;
	}
	if (bonus.allyCountScaling) {
		const allies = countMatchingFrontAllies(attackerSide, bonus.allyCountScaling.element);
		const scaled = allies * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
	}
	if (bonus.coinFlips) {
		// 프리뷰에서는 멀티 코인 기대값(절반 앞면 올림) 또는 기본+앞면 보너스 기대치 표시
		if (bonus.coinFlips.replaceBase) {
			const expectedHeads = Math.ceil(bonus.coinFlips.count / 2);
			coreDmg = expectedHeads * bonus.coinFlips.damagePerHead;
		}
	}

	coreDmg += getConditionalDamage(attackerSide, attacker, defender, bonus, attackCost);

	// 피해를 주지 않는 기술에는 약점이나 추가 피해가 붙지 않는다
	if (coreDmg <= 0 && rawBase <= 0) return { total: 0, hitWeakness: false };

	let total =
		coreDmg +
		attackerSide.turnDamageBoost +
		computeTacticalAuraAttackBoost(attackerSide, atkElem, attackCostLen) -
		attacker.tempAttackPenalty;

	if (attacker.card.types?.includes('Fire')) {
		total += attackerSide.fireDamageBoost;
	}
	if (attacker.overheatUntilTurn >= match.turnNumber) {
		total -= 10;
	}
	if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) {
		total += bonus.selfWoundedBonus;
	}
	if (bonus.woundedTargetBonus > 0 && defender && !defender.faceDown && defender.damage > 0) {
		total += bonus.woundedTargetBonus;
	}
	if (bonus.fullHpTargetBonus > 0 && defender && !defender.faceDown && defender.damage === 0) {
		total += bonus.fullHpTargetBonus;
	}
	if (bonus.enemyEnergyScaling > 0 && defender && !defender.faceDown) {
		total += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
	}
	if (bonus.overchargePerEnergy > 0) {
		const extraEnergies = Math.max(0, attacker.attachedEnergies.length - attackCostLen);
		total += extraEnergies * bonus.overchargePerEnergy;
	}

	const resonance = resolveResonanceEffect(
		bonus.resonanceTheme,
		match.sharedField?.stadiumTheme
	);
	total += getTerrainBonus(
		match,
		atkElem,
		resonance,
		getTacticalOpponent(match, attackerSide.id).frontRow.some(
			(m) => m !== null && m.instanceId !== defender?.instanceId
		)
	);

	let hitWeakness = false;
	if (defender && !defender.faceDown && defender.card.weaknesses?.some((w) => w.type === atkElem)) {
		total += 20;
		hitWeakness = true;
	}
	const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
	if (defender?.evadeTurn === match.turnNumber) return { total: 0, hitWeakness: false };
	if (defender && !defender.faceDown) {
		total -= computeTacticalAuraSelfShield(defender);
		if (!ignoreShield && defender.tempShield > 0) {
			total -= defender.tempShield;
		}
	}
	return { total: Math.max(0, total), hitWeakness };
}

export interface PreparedTacticalAttack {
	error?: string;
	openedChain?: boolean;
	aiTrapSlotToFire?: number;
	ready?: boolean;
	attackerSideId?: PlayerId;
	attackerSlotIndex?: number;
	targetSlotIndex?: number;
	attackIndex?: number;
	attackerInstanceId?: string;
	defenderInstanceId?: string;
	attackerName?: string;
	defenderName?: string;
	attackName?: string;
	element?: string;
	previewDamage?: number;
	hitWeakness?: boolean;
	willKo?: boolean;
	/** 상대에게 아무것도 하지 않고 내 쪽에만 효과가 있다 */
	selfOnly?: boolean;
}

export function prepareTacticalAttack(
	match: TacticalMatchState,
	attackerSlotIndex: number,
	attackIndex: number,
	targetSlotIndex: number,
	skipChainCheck = false,
	choices?: AttackChoices
): PreparedTacticalAttack {
	if (match.winner || match.pendingChain) return { error: '현재 체인 응답 대기 중입니다.' };
	if (match.turnNumber === 1 && match.activePlayer === match.firstPlayer) {
		return {
			error: '선공 첫 번째 턴에는 공격할 수 없습니다. 함정·매복 세팅 후 [턴 종료]를 눌러주세요!'
		};
	}

	const me = getTacticalPlayer(match, match.activePlayer);
	const opp = getTacticalOpponent(match, match.activePlayer);
	if (me.attackedThisTurn) return { error: '배틀 페이즈 공격은 한 턴에 1번만 가능합니다.' };

	const attacker = me.frontRow[attackerSlotIndex];
	if (!attacker) return { error: '공격할 포켓몬 슬롯이 비어 있습니다.' };
	if (attacker.faceDown) {
		return { error: '뒷면 매복 상태에서는 공격할 수 없습니다. 먼저 앞면 반전을 수행하세요!' };
	}
	const locked = getAttackLockReason(attacker, match.turnNumber);
	if (locked) return { error: locked };

	const atk = attacker.card.attacks?.[attackIndex];
	if (!atk) return { error: '유효하지 않은 기술입니다.' };
	if (isAttackLockedByOverheat(attacker, attackIndex, match.turnNumber)) {
		return {
			error: `🌡️ 오버히트 봉인 중! 이번 턴에는 주력 기술 '${atk.name}'을(를) 사용할 수 없습니다.`
		};
	}
	if (!canPayAttackCost(attacker.attachedEnergies, atk.cost)) {
		return { error: `'${atk.name}' 기술에 필요한 에너지(${atk.cost.length}개)가 부족합니다.` };
	}

	const defender = opp.frontRow[targetSlotIndex];
	if (!defender) return { error: '타격할 상대 출전 존 포켓몬을 선택해주세요.' };

	if (!skipChainCheck) {
		const readyTraps: number[] = [];
		opp.trapRow.forEach((slot, idx) => {
			if (
				slot &&
				slot.card.tactical.trapTrigger === 'on-attack' &&
				canActivateTrapNow(slot, match.turnNumber).ok
			) {
				readyTraps.push(idx);
			}
		});

		if (readyTraps.length > 0) {
			if (match.mode === 'online-sim' && opp.id === 'p2') {
				return {
					aiTrapSlotToFire: readyTraps[0],
					attackerSideId: me.id,
					attackerSlotIndex,
					targetSlotIndex,
					attackIndex
				};
			}
			chainSeq += 1;
			match.pendingChain = {
				id: `atk-chain-${chainSeq}`,
				trigger: 'on-attack',
				defender: opp.id,
				availableTrapSlotIndices: readyTraps,
				attackerSlotIndex,
				targetSlotIndex,
				attackIndex
			};
			return { openedChain: true };
		}
	}

	// 복사한 기술을 골랐으면 그 기술로 계산하고 보여 준다
	const used = choices?.copied ?? atk;
	const calc = previewTacticalDamage(match, me, attacker, defender, used.damage, used.text, used.cost);
	const spec = parseAttackBonusSpec(used.text, used.damage);
	const willKo = !defender.faceDown && defender.damage + calc.total >= (defender.card.hp ?? 70);
	const elem =
		used.cost.find((c) => c !== 'Colorless') ?? attacker.card.types?.[0] ?? 'Colorless';

	return {
		ready: true,
		attackerSideId: me.id,
		attackerSlotIndex,
		targetSlotIndex,
		attackIndex,
		attackerInstanceId: attacker.instanceId,
		defenderInstanceId: defender.instanceId,
		attackerName: attacker.card.name,
		defenderName: defender.faceDown ? '매복 포켓몬' : defender.card.name,
		attackName: atk.name,
		element: elem,
		previewDamage: calc.total,
		hitWeakness: calc.hitWeakness,
		willKo,
		selfOnly:
			getBaseDamage(used) === 0 &&
			Boolean(spec.chargeEnergy || spec.callToBench || spec.switchSelf)
	};
}

export interface TacticalAttackCommitResult {
	flippedCard?: TacticalCard;
	coinResults?: boolean[];
	finalDamage?: number;
	hitWeakness?: boolean;
	isKo?: boolean;
	effectBadges?: string[];
	extraHits?: TacticalExtraHit[];
	/** 실패했거나 피했거나 막혀서 피해가 없다. 원래 피해가 없는 기술은 아니다 */
	missed?: boolean;
	/** 공격한 사람에게 보여 줄 상대 패 */
	revealedHand?: TacticalCard[];
}

export function commitTacticalAttack(
	match: TacticalMatchState,
	attackerSlotIndex: number,
	attackIndex: number,
	initialTargetSlot: number,
	trapOutcome?: TrapResolutionOutcome,
	choices?: AttackChoices
): TacticalAttackCommitResult {
	if (match.winner) return {};
	const atkSide = getTacticalPlayer(match, match.activePlayer);
	const defSide = getTacticalOpponent(match, match.activePlayer);

	if (trapOutcome?.negateAttack) {
		finishAttack(match);
		return {};
	}

	const attacker = atkSide.frontRow[attackerSlotIndex];
	if (!attacker) {
		finishAttack(match);
		return {};
	}

	const targetIdx = trapOutcome?.redirectedTargetSlot ?? initialTargetSlot;
	const defender = defSide.frontRow[targetIdx];
	if (!defender) {
		finishAttack(match);
		return {};
	}

	let atkSpec = attacker.card.attacks?.[attackIndex] ?? attacker.card.attacks?.[0];

	// 대기 자리를 노리는 기술은 앞의 포켓몬을 건드리지 않는다
	const snipedIdx = defSide.bench.findIndex((m) => m !== null && m.instanceId === choices?.snipeId);

	let flippedCard: TacticalCard | undefined;
	const wasFaceDown = defender.faceDown && snipedIdx < 0;
	if (wasFaceDown) {
		flippedCard = defender.card;
		triggerMonsterFlip(match, defSide.id, targetIdx, false);
		if (match.winner) return { flippedCard };
	}

	const liveAttacker = atkSide.frontRow[attackerSlotIndex];
	const liveDefender = defSide.frontRow[targetIdx];
	if (!liveAttacker || !liveDefender) {
		finishAttack(match);
		return { flippedCard };
	}

	const effectBadges: string[] = [];
	if (parseAttackBonusSpec(atkSpec?.text, atkSpec?.damage).copyAttack) {
		const copied = choices?.copied ?? pickCopiedAttack(liveAttacker, defSide);
		effectBadges.push(copied ? `복사: ${copied.name}` : '쓸 수 있는 기술 없음');
		if (copied) atkSpec = copied;
	}
	const rawBaseDmg = getBaseDamage(atkSpec);
	const bonus = parseAttackBonusSpec(atkSpec?.text, atkSpec?.damage);
	const evading = liveDefender.evadeTurn === match.turnNumber;
	if (evading) effectBadges.push('💨 회피!');
	const atkElem = liveAttacker.card.types?.[0] ?? 'Colorless';
	const defElem = liveDefender.card.types?.[0] ?? 'Colorless';
	const fieldId = match.sharedField?.card.tactical.fieldId;
	const fxNotes: string[] = [];

	// 1. 코인 토스 실행
	let coinResults: boolean[] | undefined;
	let heads = 0;
	let attackFailedOnCoin = false;
	let coreDmg = rawBaseDmg;
	const extraHits: TacticalExtraHit[] = [];
	const randomHits = [0, 0, 0];
	if (bonus.randomHits) {
		const slots = [0, 1, 2].filter((i) => defSide.frontRow[i]);
		for (let i = 0; i < bonus.randomHits; i += 1) {
			randomHits[slots[Math.floor(Math.random() * slots.length)]] += 1;
		}
		coreDmg = randomHits[targetIdx] * rawBaseDmg;
	}
	const sniping = bonus.snipe !== null && snipedIdx >= 0;
	if (sniping) coreDmg = 0;
	let snipedDmg = 0;
	let snipedKo = false;

	if (bonus.allyCountScaling) {
		const allies = countMatchingFrontAllies(atkSide, bonus.allyCountScaling.element);
		const scaled = allies * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
		fxNotes.push(`전열 공명 ×${allies}`);
	}

	if (bonus.coinFlips) {
		coinResults = choices?.coins ? [...choices.coins] : rollCoinFlips(bonus.coinFlips.count);
		// 끝없이 이어지지 않게 12번까지만 던진다
		while (bonus.coinFlips.untilTails && coinResults.at(-1) && coinResults.length < 12) {
			coinResults.push(...rollCoinFlips(1));
		}
		heads = coinResults.filter(Boolean).length;
		if (bonus.failOnTails && !coinResults[0]) {
			attackFailedOnCoin = true;
			coreDmg = 0;
			fxNotes.push('🪙 뒷면 실패!');
			effectBadges.push('🪙 TAILS · 빗나감!');
		} else if (bonus.coinFlips.replaceBase) {
			coreDmg = heads * bonus.coinFlips.damagePerHead;
			fxNotes.push(`🪙 앞면 ${heads}/${coinResults.length}회`);
			effectBadges.push(`🪙 앞면 ${heads}/${coinResults.length}회!`);
		} else if (bonus.coinFlips.bonusOnHead > 0) {
			if (bonus.coinFlips.needsAllHeads ? heads === coinResults.length : coinResults[0]) {
				coreDmg += bonus.coinFlips.bonusOnHead;
				fxNotes.push(`🪙 앞면 +${bonus.coinFlips.bonusOnHead}!`);
				effectBadges.push(`🪙 HEADS +${bonus.coinFlips.bonusOnHead}!`);
			} else {
				fxNotes.push('🪙 뒷면');
				effectBadges.push('🪙 TAILS');
			}
		}
	}

	if (!attackFailedOnCoin) {
		const conditional = getConditionalDamage(atkSide, liveAttacker, liveDefender, bonus, atkSpec?.cost ?? []);
		if (conditional > 0) {
			coreDmg += conditional;
			fxNotes.push(`조건 달성 +${conditional}`);
			effectBadges.push(`조건 달성 +${conditional}!`);
		}
	}

	// 2. 오버차지 (초과 에너지 전량 소모 폭딜)
	let overchargedCount = 0;
	if (!attackFailedOnCoin && bonus.overchargePerEnergy > 0) {
		const baseCostLen = atkSpec?.cost.length ?? 2;
		overchargedCount = Math.max(0, liveAttacker.attachedEnergies.length - baseCostLen);
		if (overchargedCount > 0) {
			liveAttacker.attachedEnergies.splice(baseCostLen, overchargedCount);
			atkSide.trashedEnergy += overchargedCount;
			const ocBonus = overchargedCount * bonus.overchargePerEnergy;
			coreDmg += ocBonus;
			fxNotes.push(`⚡오버차지 ×${overchargedCount} (+${ocBonus})`);
			effectBadges.push(`⚡ 오버차지 +${ocBonus}!`);
		}
	}

	// 3. 스타디움 지형 공명 판정 (상단 배경 스킨과 분리하여 실제 발동된 sharedField만 인정)
	const resonance = !attackFailedOnCoin
		? resolveResonanceEffect(bonus.resonanceTheme, match.sharedField?.stadiumTheme)
		: {
				active: false,
				label: '',
				bonusDamage: 0,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
	if (resonance.active) {
		fxNotes.push(resonance.label);
		effectBadges.push(resonance.label);
	}

	let total = 0;
	let hitWeakness = false;
	const moveCostLen = atkSpec?.cost.length ?? 1;

	if (!attackFailedOnCoin && (coreDmg > 0 || (rawBaseDmg > 0 && !bonus.randomHits && !sniping))) {
		const auraBoost = computeTacticalAuraAttackBoost(atkSide, atkElem, moveCostLen);
		if (auraBoost > 0) fxNotes.push(`오라 +${auraBoost}`);

		total = coreDmg + atkSide.turnDamageBoost + auraBoost - liveAttacker.tempAttackPenalty;
		if (liveAttacker.card.types?.includes('Fire')) {
			total += atkSide.fireDamageBoost;
		}
		if (liveAttacker.overheatUntilTurn >= match.turnNumber) {
			total -= 10;
		}
		if (bonus.selfWoundedBonus > 0 && liveAttacker.damage > 0) {
			total += bonus.selfWoundedBonus;
			fxNotes.push(`역경 +${bonus.selfWoundedBonus}`);
		}
		if (bonus.woundedTargetBonus > 0 && liveDefender.damage > 0) {
			total += bonus.woundedTargetBonus;
			fxNotes.push(`급소 +${bonus.woundedTargetBonus}`);
		}
		if (bonus.fullHpTargetBonus > 0 && liveDefender.damage === 0) {
			total += bonus.fullHpTargetBonus;
			fxNotes.push(`선제 +${bonus.fullHpTargetBonus}`);
			effectBadges.push(`⚡ 선제 기습 +${bonus.fullHpTargetBonus}!`);
		}
		if (bonus.enemyEnergyScaling > 0 && liveDefender.attachedEnergies.length > 0) {
			const eScale = liveDefender.attachedEnergies.length * bonus.enemyEnergyScaling;
			total += eScale;
			fxNotes.push(`상대 에너지 비례 +${eScale}`);
		}

		if (fieldId === 'field-volcano' && wasFaceDown && defElem === 'Fire') total -= 15;
		const hasOtherEnemy = defSide.frontRow.some((m, idx) => m !== null && idx !== targetIdx);
		if (resonance.splashDamage > 0 && !hasOtherEnemy) fxNotes.push('심해 집중 파도 +5');
		const terrainBonus = getTerrainBonus(match, atkElem, resonance, hasOtherEnemy);
		total += terrainBonus;
		// 공명은 이름표가 따로 있다
		if (terrainBonus > 0 && !resonance.active) effectBadges.push(`🏟️ 체육관 +${terrainBonus}`);

		if (liveDefender.card.weaknesses?.some((w) => w.type === atkElem)) {
			total += 20;
			hitWeakness = true;
		}
		if (trapOutcome?.halveDamage) {
			total = Math.floor(total * 0.5);
		}

		const auraShield = computeTacticalAuraSelfShield(liveDefender);
		if (auraShield > 0) {
			total -= auraShield;
			fxNotes.push(`상대 중갑 -${auraShield}`);
		}
		const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
		if (!ignoreShield && liveDefender.tempShield > 0) {
			total = Math.max(0, total - liveDefender.tempShield);
			liveDefender.tempShield = 0;
		} else {
			total = Math.max(0, total);
		}
	}
	if (evading) {
		total = 0;
		hitWeakness = false;
	}

	liveDefender.damage += total;
	atkSide.attackedThisTurn = true;

	const hitSelf = (damage: number) =>
		extraHits.push({ owner: atkSide.id, zone: 'front', slotIndex: attackerSlotIndex, damage });

	// 수비자의 기존 반격 가시(Thorns) 발동
	if (total > 0 && liveDefender.thornsDamage > 0) {
		const thorns = liveDefender.thornsDamage;
		liveDefender.thornsDamage = 0;
		liveAttacker.damage += thorns;
		hitSelf(thorns);
		fxNotes.push(`🌵가시 반사 ${thorns}`);
	}

	if (!attackFailedOnCoin) {
		if (bonus.discardSelfEnergy > 0) {
			for (let i = 0; i < bonus.discardSelfEnergy; i += 1) {
				const at = bonus.discardSelfElement
					? liveAttacker.attachedEnergies.indexOf(bonus.discardSelfElement)
					: liveAttacker.attachedEnergies.length - 1;
				if (at < 0) break;
				liveAttacker.attachedEnergies.splice(at, 1);
				atkSide.trashedEnergy += 1;
			}
			fxNotes.push(`에너지 -${bonus.discardSelfEnergy === 99 ? '전량' : bonus.discardSelfEnergy}`);
		}
		const healing = bonus.selfHeal + (bonus.drainDamage ? total : 0);
		if (healing > 0 && liveAttacker.damage > 0) {
			const healed = Math.min(liveAttacker.damage, healing);
			liveAttacker.damage -= healed;
			fxNotes.push(`HP +${healed}`);
			if (bonus.drainDamage) effectBadges.push(`HP +${healed} 흡수!`);
		}
		if (resonance.healAllies > 0) {
			for (const m of atkSide.frontRow) {
				if (m && m.damage > 0) m.damage = Math.max(0, m.damage - resonance.healAllies);
			}
			fxNotes.push(`전열 치유 +${resonance.healAllies}`);
		}
		if (bonus.selfShield > 0) {
			liveAttacker.tempShield = Math.max(liveAttacker.tempShield, bonus.selfShield);
			fxNotes.push(`방어막 -${bonus.selfShield}`);
		}
		if (bonus.thornsCounter > 0) {
			liveAttacker.thornsDamage = Math.max(liveAttacker.thornsDamage, bonus.thornsCounter);
			fxNotes.push(`🌵가시 +${bonus.thornsCounter}`);
		}
		if (bonus.enemyWeaken > 0 && !evading) {
			liveDefender.tempAttackPenalty = Math.max(liveDefender.tempAttackPenalty, bonus.enemyWeaken);
			fxNotes.push(`상대 공깎 -${bonus.enemyWeaken}`);
			if (rawBaseDmg === 0) effectBadges.push(`상대 피해 -${bonus.enemyWeaken}!`);
		}
		if (bonus.disruptEnemyEnergy && !evading && liveDefender.attachedEnergies.length > 0) {
			liveDefender.attachedEnergies.pop();
			defSide.trashedEnergy += 1;
			fxNotes.push('상대 에너지 -1 교란');
			effectBadges.push('🔮 에너지 해킹!');
		}
		if (bonus.sealEnemyTrap) {
			const unsealed = defSide.trapRow.find((t) => t !== null && t.sealedTurn < match.turnNumber + 1);
			if (unsealed) {
				unsealed.sealedTurn = match.turnNumber + 1;
				fxNotes.push('상대 함정 1턴 봉인');
				effectBadges.push('🔒 함정 봉인!');
			}
		}
		const totalDraw = bonus.drawCards + resonance.drawCards;
		if (totalDraw > 0) {
			const drawn = drawCards(atkSide, totalDraw);
			if (drawn > 0) fxNotes.push(`${drawn}드로우`);
		}
		if (bonus.searchBasicCount > 0) {
			let found = 0;
			for (let i = 0; i < bonus.searchBasicCount; i += 1) {
				const bIdx = atkSide.deck.findIndex((c) => isBasicPokemon(c) && !c.tactical.fossil);
				if (bIdx === -1) break;
				const [picked] = atkSide.deck.splice(bIdx, 1);
				atkSide.hand.push(picked);
				found += 1;
			}
			if (found > 0) fxNotes.push(`기본 포켓몬 +${found}`);
		}
		const splashTotal = bonus.benchSplash + resonance.splashDamage;
		if (splashTotal > 0) {
			const others = [
				...defSide.frontRow.map((mon, slotIndex) => ({ mon, slotIndex, zone: 'front' as const })),
				...defSide.bench.map((mon, slotIndex) => ({ mon, slotIndex, zone: 'bench' as const }))
			].filter(({ mon }) => mon !== null && mon !== liveDefender && mon.evadeTurn !== match.turnNumber);
			const hit = bonus.splashAll ? others : others.filter((o) => o.zone === 'front').slice(0, 1);
			for (const { mon, slotIndex, zone } of hit) {
				mon!.damage += splashTotal;
				extraHits.push({ owner: defSide.id, zone, slotIndex, damage: splashTotal });
			}
			if (hit.length > 0) fxNotes.push(`스플래시 ${splashTotal} ×${hit.length}`);
		}
		const sniped = sniping ? defSide.bench[snipedIdx] : null;
		if (sniped && sniped.evadeTurn !== match.turnNumber) {
			sniped.damage += rawBaseDmg;
			snipedDmg = rawBaseDmg;
			snipedKo = sniped.damage >= (sniped.card.hp ?? 70);
		}
		randomHits.forEach((count, slotIndex) => {
			if (count === 0 || slotIndex === targetIdx) return;
			if (defSide.frontRow[slotIndex]?.faceDown) triggerMonsterFlip(match, defSide.id, slotIndex, false);
			const mon = defSide.frontRow[slotIndex];
			if (!mon || mon.evadeTurn === match.turnNumber) return;
			mon.damage += count * rawBaseDmg;
			extraHits.push({ owner: defSide.id, zone: 'front', slotIndex, damage: count * rawBaseDmg });
		});
		if (bonus.selfRecoil > 0 && !(bonus.recoilOnTails && heads > 0)) {
			liveAttacker.damage += bonus.selfRecoil;
			hitSelf(bonus.selfRecoil);
			fxNotes.push(`반동 피해 ${bonus.selfRecoil}`);
		}

		// 상태이상 부여 (기본 기술 상태이상 or 지형 공명 상태이상)
		const statusFromMove =
			bonus.inflictStatus && (!bonus.statusRequiresCoinHead || Boolean(coinResults?.[0]))
				? bonus.inflictStatus
				: undefined;
		const finalInflictStatus = statusFromMove ?? resonance.inflictStatus;
		if (finalInflictStatus && !evading && liveDefender.damage < (liveDefender.card.hp ?? 70)) {
			liveDefender.status = finalInflictStatus;
			const meta = CONDITION_KO_META[finalInflictStatus];
			fxNotes.push(`${meta.icon}${meta.label} 부여`);
			effectBadges.push(`${meta.icon} ${meta.label}!`);
		}
	}

	const effects = {
		match,
		atkSide,
		defSide,
		attacker: liveAttacker,
		defender: liveDefender,
		bonus,
		heads,
		badges: effectBadges,
		extraHits,
		choices
	};
	if (!attackFailedOnCoin) applyAttackEffects(effects);

	let overheatNote = fxNotes.length > 0 ? ` [${fxNotes.join(' · ')}]` : '';
	if (rawBaseDmg >= 90) {
		liveAttacker.overheatUntilTurn = match.turnNumber + 2;
		overheatNote += ' [🌡️오버히트 1턴 예열]';
	}

	const defenderKo = liveDefender.damage >= (liveDefender.card.hp ?? 70);
	if (defenderKo && bonus.koBonusEnergy && atkSide.frontRow[attackerSlotIndex]) {
		liveAttacker.attachedEnergies.push(atkElem);
		overheatNote += ` [⚡처형 에너지 +1]`;
	}

	pushTacticalLog(
		match,
		atkSide.id,
		`⚔️ '${liveAttacker.card.name}' ▶ '${liveDefender.card.name}'에게 [${atkSpec?.name ?? '공격'}] ${total} 피해!${overheatNote}`,
		'attack'
	);

	const revealedHand = bonus.revealEnemyHand && !attackFailedOnCoin ? [...defSide.hand] : undefined;
	sweepKnockouts(match, liveAttacker);
	if (!match.winner) {
		if (!attackFailedOnCoin) {
			applyAttackMoves(effects);
			resolveTacticalVictoryCheck(match);
		}
		finishAttack(match);
	}
	return {
		flippedCard,
		coinResults,
		finalDamage: total + snipedDmg,
		hitWeakness,
		isKo: defenderKo || snipedKo,
		effectBadges,
		missed: attackFailedOnCoin || (evading && !sniping) || (total + snipedDmg === 0 && rawBaseDmg > 0),
		extraHits,
		revealedHand
	};
}

/** 빈 출전 존은 공격받지 않으므로, 비운 채로 차례를 넘기지 못하게 대기 중인 포켓몬을 내보낸다 */
function fillEmptyFront(match: TacticalMatchState, side: TacticalPlayerState) {
	if (side.frontRow.some(Boolean)) return;
	const remainingHp = (m: TacticalMonsterSlot) => (m.card.hp ?? 70) - m.damage;
	let pick = -1;
	side.bench.forEach((m, idx) => {
		if (m && (pick < 0 || remainingHp(m) > remainingHp(side.bench[pick]!))) pick = idx;
	});
	if (pick < 0) return;
	const mon = side.bench[pick]!;
	side.bench[pick] = null;
	mon.slotIndex = 0;
	mon.enteredFront = true;
	side.frontRow[0] = mon;
	const text = `출전 존이 비어 대기하던 '${mon.card.name}'이(가) 출전했습니다.`;
	pushTacticalLog(match, side.id, text, 'rule');
	setNotice(match, text);
}

function setNotice(match: TacticalMatchState, text: string) {
	match.notice = { id: `${match.roomId}-${match.turnNumber}-${Math.random().toString(36).slice(2, 8)}`, text };
}

/** 공격을 마친다. 사람은 턴 종료를 직접 누르고, AI의 차례는 바로 끝난다 */
function finishAttack(match: TacticalMatchState) {
	getTacticalPlayer(match, match.activePlayer).attackedThisTurn = true;
	if (match.mode === 'online-sim' && match.activePlayer === 'p2') endTacticalTurn(match);
}

/** 시간 안에 턴을 끝내지 않는 일이 거듭되면 진다 */
export function loseByTime(match: TacticalMatchState, loser: PlayerId) {
	if (match.winner) return;
	const side = getTacticalPlayer(match, loser);
	const other = getTacticalOpponent(match, loser);
	match.winner = other.id;
	match.endedBy = 'time-out';
	match.winReason = `${side.name}의 시간이 거듭 다 되어 ${other.name} 승리!`;
	pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
}

export function endTacticalTurn(match: TacticalMatchState) {
	if (match.winner || match.pendingChain) return;
	const ending = getTacticalPlayer(match, match.activePlayer);

	if (match.sharedField?.card.tactical.fieldId === 'field-abyss') {
		ending.frontRow.forEach((m) => {
			if (m && m.card.types?.includes('Water')) {
				m.damage = Math.max(0, m.damage - 15);
			}
		});
	}

	// 1. 턴을 마치는 진영의 마비 자동 해제 및 임시 버프 초기화
	[...ending.frontRow, ...ending.bench].forEach((m) => {
		if (m) {
			if (m.status === 'paralyzed') {
				m.status = 'normal';
				pushTacticalLog(match, ending.id, `⚡ '${m.card.name}'의 마비 상태가 해제되었습니다.`, 'rule');
			}
			m.tempAttackPenalty = 0;
			m.evolvedThisTurn = false;
		}
	});
	ending.turnDamageBoost = 0;
	ending.fireDamageBoost = 0;

	// 2. 포켓몬 체크업 (양 진영 독 / 화상 / 잠듦 판정)
	for (const side of [match.p1, match.p2]) {
		// 대기 중인 포켓몬은 자기 차례가 끝날 때만 피해를 받는다(출전 중의 절반)
		const affected = side === ending ? [...side.frontRow, ...side.bench] : side.frontRow;
		for (const m of affected) {
			if (!m || m.faceDown || m.status === 'normal') continue;
			if (m.status === 'poisoned') {
				m.damage += 10;
				pushTacticalLog(match, side.id, `☠️ 독 피해! '${m.card.name}' HP -10`, 'rule');
			} else if (m.status === 'burned') {
				m.damage += 15;
				const cured = Math.random() >= 0.5;
				if (cured) m.status = 'normal';
				pushTacticalLog(
					match,
					side.id,
					`🔥 화상 피해! '${m.card.name}' HP -15${cured ? ' (🪙앞면: 화상 자연 회복!)' : ''}`,
					'rule'
				);
			} else if (m.status === 'asleep') {
				const wokeUp = Math.random() >= 0.5;
				if (wokeUp) {
					m.status = 'normal';
					pushTacticalLog(match, side.id, `🌅 '${m.card.name}'이(가) 잠에서 깨어났습니다!`, 'rule');
				}
			}
		}
	}
	sweepKnockouts(match);
	if (match.winner) return;
	fillEmptyFront(match, ending);
	countDownRescue(match, ending);
	if (match.winner) return;

	const nextId = match.activePlayer === 'p1' ? 'p2' : 'p1';
	match.activePlayer = nextId;
	match.turnNumber += 1;

	const nextSide = getTacticalPlayer(match, nextId);
	[...nextSide.frontRow, ...nextSide.bench].forEach((m) => {
		if (m) {
			m.tempShield = 0;
			m.thornsDamage = 0;
		}
	});
	nextSide.summonedThisTurn = false;
	nextSide.energyAttachedThisTurn = false;
	nextSide.supporterUsedThisTurn = false;
	nextSide.fieldPlayedThisTurn = false;
	nextSide.attackedThisTurn = false;
	nextSide.retreatedThisTurn = false;
	nextSide.retreatedInstanceId = null;

	if (drawCards(nextSide, 1) === 0 && nextSide.deck.length === 0) {
		match.winner = ending.id;
		match.endedBy = 'deck-out';
		match.winReason = `${nextSide.name} 덱 소진(Deck Out)으로 ${ending.name} 승리!`;
		pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
		return;
	}

	pushTacticalLog(match, 'system', `── 턴 ${match.turnNumber}: ${nextSide.name}의 차례 ──`, 'rule');
}

/** 체력이 이 값 이하로 남으면 AI가 후퇴를 고려한다 */
const AI_RETREAT_HP = 30;

function canAttackNow(match: TacticalMatchState, m: TacticalMonsterSlot | null): boolean {
	if (!m || m.faceDown || getAttackLockReason(m, match.turnNumber)) return false;
	return (m.card.attacks ?? []).some(
		(atk, k) =>
			!isAttackLockedByOverheat(m, k, match.turnNumber) &&
			canPayAttackCost(m.attachedEnergies, atk.cost)
	);
}

/** 화면에 보여 줄 AI의 행동 하나 */
export interface TacticalAiAction {
	kind:
		| 'basic-summon'
		| 'evolution'
		| 'energy-attach'
		| 'trainer-play'
		| 'trap-set'
		| 'field-deploy';
	card: TacticalCard;
	headline: string;
	subline: string;
	targetInstanceId?: string;
	/** 뒷면 카드라 속성이 드러나면 안 된다 */
	hidden?: boolean;
}

/**
 * AI의 공격 전 행동을 하나씩 처리한다. 화면은 행동 하나를 보여 준 뒤 다음으로 넘어간다.
 * null은 카드를 놓지 않고 함정이 발동한 것으로, 함정 이펙트를 먼저 보여 주라는 뜻이다.
 * 함정 응답을 기다려야 하면 멈춘다. 응답이 끝난 뒤 처음부터 다시 부르면 남은 행동을 이어 간다.
 */
export function* tacticalAiActions(match: TacticalMatchState): Generator<TacticalAiAction | null, void> {
	if (match.winner || match.activePlayer !== 'p2') return;
	const ai = match.p2;

	// 1. 이전 턴 뒷면 몬스터가 있으면 능동 플립 반전
	for (let i = 0; i < 3; i += 1) {
		const m = ai.frontRow[i];
		if (m && m.faceDown && m.summonedTurn < match.turnNumber) {
			const card = m.card;
			const instId = m.instanceId;
			manualFlipMonster(match, i);
			yield {
				kind: 'evolution',
				card,
				headline: `🔄 ${card.name} 플립 발동!`,
				subline: card.tactical.flipEffect ?? '매복 반전 효과 발동',
				targetInstanceId: instId
			};
			if (match.winner) return;
		}
	}

	const placed = (mon: TacticalMonsterSlot, slotIndex: number): TacticalAiAction => ({
		kind: mon.faceDown ? 'trap-set' : 'basic-summon',
		card: mon.card,
		headline: mon.faceDown ? '🎴 뒷면 세트' : `${mon.card.name} 출전!`,
		subline: `${slotIndex + 1}번 출전 존 배치`,
		targetInstanceId: mon.instanceId,
		hidden: mon.faceDown
	});
	const hpLeft = (m: TacticalMonsterSlot) => (m.card.hp ?? 70) - m.damage;

	// 쓰러지기 직전이고 대신 공격할 포켓몬이 있으면 후퇴
	for (let i = 0; i < 3; i += 1) {
		const m = ai.frontRow[i];
		if (!m || m.damage === 0 || hpLeft(m) > AI_RETREAT_HP) continue;
		const relief = ai.bench.findIndex((b) => b && hpLeft(b) > AI_RETREAT_HP && canAttackNow(match, b));
		const otherReady = ai.frontRow.some((other, idx) => idx !== i && canAttackNow(match, other));
		const target = relief >= 0 ? relief : otherReady ? ai.bench.findIndex((b) => b === null) : -1;
		if (target >= 0 && retreatTacticalMonster(match, i, target) === null) {
			setNotice(match, `상대가 '${m.card.name}'을(를) 후퇴시켰습니다.`);
			const relieved = ai.frontRow[i];
			if (relieved) yield placed(relieved, i);
			if (match.winner || match.pendingChain) return;
			break;
		}
	}

	// 빈 출전 존에 대기 중인 포켓몬 내보내기. 지친 포켓몬은 출전 존이 비었을 때만 나간다
	for (let i = 0; i < 3; i += 1) {
		if (ai.frontRow[i]) continue;
		const frontEmpty = !ai.frontRow.some(Boolean);
		const pick = ai.bench.findIndex(
			(b) =>
				b && b.instanceId !== ai.retreatedInstanceId && (frontEmpty || hpLeft(b) > AI_RETREAT_HP)
		);
		if (pick < 0) break;
		if (deployFromBench(match, pick, i) !== null) break;
		const deployed = ai.frontRow[i];
		if (deployed) yield placed(deployed, i);
		if (match.winner || match.pendingChain) return;
	}

	// 2. 아직 이번 턴 소환 안 했으면 기본/플립 포켓몬 소환
	if (!ai.summonedThisTurn) {
		const emptySlot = ai.frontRow.findIndex((s) => s === null);
		const monCard = ai.hand.find((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
		const emptyBench = ai.bench.findIndex((s) => s === null);
		if (emptySlot >= 0 && monCard) {
			const asFaceDown = monCard.tactical.kind === 'flip-monster';
			summonTacticalMonster(match, monCard.id, emptySlot, asFaceDown);
			const summoned = ai.frontRow[emptySlot];
			if (summoned) yield placed(summoned, emptySlot);
			if (match.winner || match.pendingChain) return;
		} else if (monCard && emptyBench >= 0) {
			placeOnBench(match, monCard.id, emptyBench);
			const benched = ai.bench[emptyBench];
			if (benched) yield { ...placed(benched, emptyBench), subline: '대기' };
		}
	}

	// 3. 프리체인 함정 발동
	for (let i = 0; i < 3; i += 1) {
		const t = ai.trapRow[i];
		if (
			t &&
			t.card.tactical.trapTrigger === 'free-chain' &&
			canActivateTrapNow(t, match.turnNumber).ok
		) {
			resolveTrapSlot(match, 'p2', i);
			yield null;
			if (match.winner) return;
		}
	}

	// 4. 필드 카드 / 서포트 / 함정 세트 / 에너지 부착
	if (!ai.fieldPlayedThisTurn) {
		const fieldCard = ai.hand.find((c) => c.tactical.kind === 'field');
		if (fieldCard && match.sharedField?.owner !== 'p2') {
			playTacticalFieldOrSupporter(match, fieldCard.id);
			yield {
				kind: 'field-deploy',
				card: fieldCard,
				headline: `🏟️ 공유 필드 [${fieldCard.name}]!`,
				subline: fieldCard.tactical.fieldEffect ?? '스타디움 환경 전환'
			};
		}
	}

	if (!ai.supporterUsedThisTurn) {
		// 쓸 대상이 없는 카드는 건너뛴다
		const supCard = ai.hand.find(
			(c) =>
				c.supertype === 'Trainer' &&
				c.tactical.kind === 'standard' &&
				getTrainerBlockReason(match, c) === null
		);
		if (supCard) {
			// 화면이 카드를 먼저 열어 보인 뒤에 다시 부르면 효과가 일어난다
			yield { kind: 'trainer-play', card: supCard, headline: supCard.name, subline: '' };
			playTacticalFieldOrSupporter(match, supCard.id);
			yield null;
		}
	}

	// 카드를 써서 기본 포켓몬을 새로 얻었으면 빈 출전 존에 내보낸다
	const drewBasic = ai.hand.some((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
	if (!ai.frontRow.some(Boolean) && !ai.summonedThisTurn && drewBasic) {
		yield* tacticalAiActions(match);
		return;
	}

	while (ai.trapRow.some((s) => s === null)) {
		const trapInHand = ai.hand.find((c) => c.tactical.kind === 'trap');
		if (!trapInHand) break;
		if (setTacticalTrap(match, trapInHand.id) !== null) break;
		yield {
			kind: 'trap-set',
			card: trapInHand,
			headline: '🪤 상대 함정 세트',
			subline: '후열 함정 존',
			targetInstanceId: ai.trapRow.find((t) => t?.card.id === trapInHand.id)?.instanceId,
			hidden: true
		};
	}

	if (!ai.energyAttachedThisTurn) {
		const energy = ai.hand.find((c) => c.supertype === 'Energy');
		const frontUpIdx = ai.frontRow.findIndex((m) => m !== null && !m.faceDown);
		const fallbackIdx = ai.frontRow.findIndex((m) => m !== null);
		const pickIdx = frontUpIdx >= 0 ? frontUpIdx : fallbackIdx;
		if (energy && pickIdx >= 0) {
			attachTacticalEnergy(match, energy.id, pickIdx);
			// 뒷면 매복 카드에 붙인 에너지는 속성이 드러나므로 연출을 내보내지 않음
			if (!ai.frontRow[pickIdx]?.faceDown) yield {
				kind: 'energy-attach',
				card: energy,
				headline: `${ai.frontRow[pickIdx]?.card.name} 차징!`,
				subline: `${energy.name} 부착`,
				targetInstanceId: ai.frontRow[pickIdx]?.instanceId
			};
		}
	}
}
