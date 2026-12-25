import type { PlayerId } from './battle-engine';
import type { TrapEffectId } from './tactical-catalog';
import {
	destroyMonsterDirectly,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import {
	canActivateTrapNow,
	getTrapTierLabel,
	type TacticalMatchState
} from './tactical-types';

export interface TrapResolutionOutcome {
	activated: boolean;
	error?: string;
	negateAttack?: boolean;
	halveDamage?: boolean;
	redirectedTargetSlot?: number;
}

/**
 * 세트된 함정 1장 발동 해결 (노말 4 · 레어 4 · 울트라 4)
 */
export function resolveTrapSlot(
	match: TacticalMatchState,
	ownerId: PlayerId,
	trapSlotIndex: number,
	ctx?: {
		attackerSlotIndex?: number;
		targetSlotIndex?: number;
		summonedSlotIndex?: number;
		/** 사람이 고른 자리 번호 */
		chosenSlot?: number;
	}
): TrapResolutionOutcome {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const trapSlot = owner.trapRow[trapSlotIndex];

	const check = canActivateTrapNow(trapSlot, match.turnNumber);
	if (!check.ok || !trapSlot) {
		return { activated: false, error: check.reason ?? '발동할 수 없는 함정입니다.' };
	}

	// 슬롯에서 제거 후 트래쉬 이동
	owner.trapRow[trapSlotIndex] = null;
	owner.discard.push(trapSlot.card);

	const trapId = trapSlot.card.tactical.trapId;
	const tierLabel = getTrapTierLabel(trapSlot.card.tactical.trapTier);
	const outcome: TrapResolutionOutcome = { activated: true };
	let effectLog = '';
	match.trapActivations.push({
		id: trapSlot.instanceId,
		card: trapSlot.card,
		owner: ownerId,
		slotIndex: trapSlotIndex,
		summonedSlotIndex: ctx?.summonedSlotIndex,
		targets: []
	});
	// 화면 상태로 감싼 객체에 대상을 적어야 하므로 넣은 뒤에 다시 꺼낸다
	const activation = match.trapActivations[match.trapActivations.length - 1];
	const mark = (side: PlayerId, slotIndex: number, zone: 'front' | 'trap' = 'front') => {
		if (slotIndex >= 0) activation.targets.push({ owner: side, zone, slotIndex });
	};
	/** 상대 출전 포켓몬에게 피해를 주고, 화면이 숫자를 띄울 수 있게 적어 둔다 */
	const hurt = (slotIndex: number, damage: number) => {
		const mon = opp.frontRow[slotIndex];
		if (!mon) return;
		mon.damage += damage;
		const marked = activation.targets.find(
			(t) => t.owner === opp.id && t.zone === 'front' && t.slotIndex === slotIndex
		);
		if (marked) marked.damage = damage;
		else activation.targets.push({ owner: opp.id, zone: 'front', slotIndex, damage });
	};

	switch (trapId) {
		// === 노말 함정 (4종) ===
		case 'veil-shield': {
			const defIdx = ctx?.targetSlotIndex ?? owner.frontRow.findIndex((m) => m !== null);
			const defMon = defIdx >= 0 ? owner.frontRow[defIdx] : null;
			if (defMon) {
				mark(ownerId, defIdx);
				defMon.tempShield += 30;
				effectLog = `'${defMon.faceDown ? '매복 포켓몬' : defMon.card.name}' 피해 -30 경감 배리어 전개!`;
			}
			break;
		}
		case 'smoke-swap': {
			const curIdx = ctx?.targetSlotIndex ?? 0;
			const altIdx =
				ctx?.chosenSlot ?? owner.frontRow.findIndex((m, idx) => m !== null && idx !== curIdx);
			mark(ownerId, curIdx);
			mark(ownerId, altIdx);
			if (altIdx >= 0 && owner.frontRow[altIdx]) {
				outcome.redirectedTargetSlot = altIdx;
				owner.frontRow[altIdx]!.tempShield += 20;
				effectLog = `순간이동! 타겟을 ${altIdx + 1}번 존으로 변경하고 피해 -20 경감!`;
			} else if (owner.frontRow[curIdx]) {
				owner.frontRow[curIdx]!.tempShield += 25;
				effectLog = '연막 분신 전개! 받는 피해 -25 경감!';
			}
			break;
		}
		case 'emergency-capsule': {
			const allyIdx = ctx?.chosenSlot ?? owner.frontRow.findIndex((m) => m !== null);
			const ally = allyIdx >= 0 ? owner.frontRow[allyIdx] : null;
			if (ally) {
				const elem = ally.card.types?.[0] ?? 'Colorless';
				mark(ownerId, allyIdx);
				ally.attachedEnergies.push(elem);
				effectLog = `${ally.faceDown ? '뒷면 포켓몬' : ally.card.name}에게 에너지 1개 긴급 충전!`;
			}
			break;
		}
		case 'spike-snare': {
			const sumIdx = ctx?.summonedSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const sumMon = sumIdx >= 0 ? opp.frontRow[sumIdx] : null;
			if (sumMon) {
				mark(opp.id, sumIdx);
				hurt(sumIdx, 25);
				effectLog = `방금 출전한 상대 포켓몬에게 압정뿌리기 25 피해!`;
			}
			break;
		}

		// === 레어 함정 (4종) ===
		case 'mirror-coat-prism': {
			outcome.halveDamage = true;
			const atkIdx = ctx?.attackerSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const atkMon = atkIdx >= 0 ? opp.frontRow[atkIdx] : null;
			mark(ownerId, ctx?.targetSlotIndex ?? owner.frontRow.findIndex((m) => m !== null));
			mark(opp.id, atkIdx);
			if (atkMon) {
				hurt(atkIdx, 50);
				effectLog = `받는 피해 50% 반감 + 공격한 '${atkMon.card.name}'에게 50 프리즘 반사 피해!`;
			}
			break;
		}
		case 'gravity-chain': {
			const sumIdx = ctx?.summonedSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const sumMon = sumIdx >= 0 ? opp.frontRow[sumIdx] : null;
			if (sumMon) {
				mark(opp.id, sumIdx);
				if (sumMon.attachedEnergies.length > 0) sumMon.attachedEnergies.pop();
				sumMon.overheatUntilTurn = match.turnNumber + 1;
				effectLog = `상대 출전 몬스터 에너지 파괴 & 1턴 오버히트 봉인!`;
			}
			break;
		}
		case 'trap-jammer': {
			const oppTrapIdx = ctx?.chosenSlot ?? opp.trapRow.findIndex((t) => t !== null);
			mark(opp.id, Math.max(0, oppTrapIdx), 'trap');
			if (oppTrapIdx >= 0 && opp.trapRow[oppTrapIdx]) {
				const broken = opp.trapRow[oppTrapIdx]!;
				opp.trapRow[oppTrapIdx] = null;
				opp.discard.push(broken.card);
				drawCards(owner, 1);
				effectLog = `상대 세트 함정 '${broken.card.name}' 즉시 파괴 + 1장 드로우!`;
			} else {
				drawCards(owner, 1);
				effectLog = `상대 세트 함정 없음 확인 + 1장 드로우!`;
			}
			break;
		}
		case 'lunar-cloak': {
			const faceUpIdx =
				ctx?.chosenSlot ?? owner.frontRow.findIndex((m) => m !== null && !m.faceDown);
			const ally = faceUpIdx >= 0 ? owner.frontRow[faceUpIdx] : null;
			if (ally) {
				mark(ownerId, faceUpIdx);
				ally.damage = Math.max(0, ally.damage - 30);
				ally.faceDown = true;
				ally.summonedTurn = match.turnNumber; // 같은 턴 즉시 재반전 루프 방지
				effectLog = `'${ally.card.name}' HP 30 회복 후 다시 뒷면 매복(플립 재장전)!`;
			}
			break;
		}

		// === 울트라 함정 (4종 · 에이스급 파격 성능) ===
		case 'ultra-mirror-force': {
			outcome.negateAttack = true;
			const atkIdx = ctx?.attackerSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			mark(ownerId, ctx?.targetSlotIndex ?? owner.frontRow.findIndex((m) => m !== null));
			mark(opp.id, atkIdx);
			effectLog = `상대 공격 완전 무효화 + 공격 몬스터 즉시 파괴!`;
			pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'ko');
			if (atkIdx >= 0 && opp.frontRow[atkIdx]) {
				destroyMonsterDirectly(match, opp, atkIdx, owner, '킹실드 반격');
			}
			if (match.sharedField?.card.tactical.fieldId === 'field-astral') drawCards(owner, 1);
			return outcome;
		}
		case 'ultra-feather-storm': {
			mark(opp.id, 1, 'trap');
			let destroyedCount = 0;
			for (let i = 0; i < 3; i += 1) {
				const t = opp.trapRow[i];
				if (t) {
					opp.trapRow[i] = null;
					opp.discard.push(t.card);
					destroyedCount += 1;
				}
			}
			if (match.sharedField && match.sharedField.owner === opp.id) {
				opp.discard.push(match.sharedField.card);
				match.sharedField = null;
				destroyedCount += 1;
			}
			const bonusDmg = Math.max(15, destroyedCount * 15);
			hurt(
				opp.frontRow.findIndex((m) => m !== null),
				bonusDmg
			);
			effectLog = `상대 함정·필드 ${destroyedCount}장 싹쓸이 파괴 + 후폭풍 ${bonusDmg} 직격 피해!`;
			break;
		}
		case 'ultra-judgment-bolt': {
			// 가장 위협적인(HP 높거나 앞면 에이스) 상대 몬스터 또는 지정 슬롯 플립 없이 즉사 파괴
			let targetIdx = ctx?.chosenSlot ?? -1;
			if (targetIdx < 0 || !opp.frontRow[targetIdx]) {
				let bestScore = -1;
				opp.frontRow.forEach((m, idx) => {
					if (!m) return;
					const score = (m.card.hp ?? 70) + m.attachedEnergies.length * 25;
					if (score > bestScore) {
						bestScore = score;
						targetIdx = idx;
					}
				});
			}
			mark(opp.id, targetIdx);
			effectLog = `상대 몬스터 1장 플립 발동 무시 즉시 낙뢰 파괴!`;
			pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'ko');
			if (targetIdx >= 0 && opp.frontRow[targetIdx]) {
				destroyMonsterDirectly(match, opp, targetIdx, owner, '심판의뭉치 즉사');
			}
			if (match.sharedField?.card.tactical.fieldId === 'field-astral') drawCards(owner, 1);
			return outcome;
		}
		case 'ultra-torrential-cataclysm': {
			let hitTargets = 0;
			for (let i = 0; i < 3; i += 1) {
				const m = opp.frontRow[i];
				if (m) {
					mark(opp.id, i);
					if (m.faceDown) triggerMonsterFlip(match, opp.id, i, false);
					if (opp.frontRow[i]) {
						hurt(i, 70);
						hitTargets += 1;
					}
				}
			}
			effectLog = `상대 출전 존 전체(${hitTargets}마리) 강제 노출 & 각각 70 사이코브레이크 광역 피해!`;
			break;
		}
	}

	// 노랑시티 체육관 필드 보너스: 내 함정 발동 시 1드로우
	if (match.sharedField?.card.tactical.fieldId === 'field-astral') {
		if (drawCards(owner, 1) > 0) effectLog += ' (🔮성소 공명 +1드로우)';
	}

	pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'trainer');
	sweepKnockouts(match);
	return outcome;
}

/**
 * 공격에 반응하는 함정을 썼을 때 받는 피해. 미리 정해지지 않는 함정이면 null
 */
export function previewGuardedDamage(trapId: TrapEffectId | undefined, damage: number): number | null {
	if (trapId === 'veil-shield') return Math.max(0, damage - 30);
	if (trapId === 'mirror-coat-prism') return Math.floor(damage / 2);
	if (trapId === 'ultra-mirror-force') return 0;
	return null;
}
