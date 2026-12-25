import { getActiveAbilitySpecs, type SpecialCondition } from './ability-effects';
import type { PlayerId } from './battle-engine';
import {
	RESCUE_TURNS,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState
} from './tactical-types';

let logSeq = 1;

export const CONDITION_KO_META: Record<
	Exclude<SpecialCondition, 'normal'>,
	{ icon: string; label: string }
> = {
	poisoned: { icon: '☠️', label: '독' },
	burned: { icon: '🔥', label: '화상' },
	paralyzed: { icon: '⚡', label: '마비' },
	asleep: { icon: '💤', label: '잠듦' }
};

export function pushTacticalLog(
	match: TacticalMatchState,
	actor: PlayerId | 'system',
	text: string,
	highlight?: 'attack' | 'ko' | 'trainer' | 'rule'
) {
	logSeq += 1;
	match.logs = [
		{ id: `tlog-${Date.now()}-${logSeq}`, turn: match.turnNumber, actor, text, highlight },
		...match.logs
	].slice(0, 45);
}

export function getTacticalPlayer(match: TacticalMatchState, id: PlayerId): TacticalPlayerState {
	return id === 'p1' ? match.p1 : match.p2;
}

export function getTacticalOpponent(match: TacticalMatchState, id: PlayerId): TacticalPlayerState {
	return id === 'p1' ? match.p2 : match.p1;
}

export function drawCards(player: TacticalPlayerState, count: number): number {
	let drawn = 0;
	for (let i = 0; i < count; i += 1) {
		const top = player.deck.shift();
		if (!top) break;
		player.hand.push(top);
		drawn += 1;
	}
	return drawn;
}

function firstAliveSlot(side: TacticalPlayerState): TacticalMonsterSlot | null {
	return side.frontRow.find((s): s is TacticalMonsterSlot => s !== null) ?? null;
}

export function applyEnterOrEvolveAbilities(
	match: TacticalMatchState,
	ownerId: PlayerId,
	slotIndex: number,
	triggerKind: 'on-enter' | 'on-evolve',
	zone: 'front' | 'bench' = 'front'
) {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const slot = (zone === 'bench' ? owner.bench : owner.frontRow)[slotIndex];
	if (!slot || slot.faceDown) return;

	const specs = getActiveAbilitySpecs(slot.card).filter((s) => s.kind === triggerKind);
	for (const spec of specs) {
		const notes: string[] = [];
		if (spec.enterPeekTrap) {
			const unrevealedTrap = opp.trapRow.find((t) => t !== null && !t.revealed);
			if (unrevealedTrap) {
				unrevealedTrap.revealed = true;
				notes.push(`상대 세트 함정 '${unrevealedTrap.card.name}' 투시 공개`);
			}
		}
		if (spec.enterHealAllies && spec.enterHealAllies > 0) {
			let healedAny = 0;
			for (const ally of owner.frontRow) {
				if (ally && ally.damage > 0) {
					ally.damage = Math.max(0, ally.damage - spec.enterHealAllies);
					healedAny += 1;
				}
			}
			if (healedAny > 0) notes.push(`아군 ${healedAny}마리 HP +${spec.enterHealAllies} 회복`);
		}
		if (spec.enterAttachSelfEnergy) {
			const elem = slot.card.types?.[0] ?? 'Colorless';
			slot.attachedEnergies.push(elem);
			notes.push(`주력 [${elem}] 에너지 +1 충전`);
		}
		if (notes.length > 0) {
			pushTacticalLog(
				match,
				ownerId,
				`✨ 특성 [${spec.name}] 발동! (${notes.join(' · ')})`,
				'trainer'
			);
		}
	}
}

/** 전멸했고 손패에도 내보낼 포켓몬이 없는 쪽의 카운트다운을 시작한다 */
function updateRescue(match: TacticalMatchState) {
	for (const side of [match.p1, match.p2]) {
		if ([...side.frontRow, ...side.bench].some(Boolean)) {
			side.rescue = null;
			continue;
		}
		// 첫 차례를 마치기 전의 빈 판은 전멸이 아니다
		const firstTurn = side.id === match.firstPlayer ? 1 : 2;
		const played =
			match.turnNumber > firstTurn || match.knockouts.some((k) => k.owner === side.id);
		const canSummon = side.hand.some((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
		if (side.rescue || !played || canSummon) continue;
		side.rescue = { turnsLeft: RESCUE_TURNS, startedTurn: match.turnNumber };
		pushTacticalLog(match, side.id, `포켓몬이 모두 쓰러졌습니다. ${RESCUE_TURNS}턴 안에 내보내야 합니다.`, 'rule');
	}
}

/** 전멸한 채로 자기 턴을 끝내면 남은 턴을 줄이고, 다 쓰면 진다 */
export function countDownRescue(match: TacticalMatchState, side: TacticalPlayerState) {
	if (!side.rescue || side.rescue.startedTurn === match.turnNumber) return;
	side.rescue.turnsLeft -= 1;
	if (side.rescue.turnsLeft > 0) return;
	const winner = getTacticalOpponent(match, side.id);
	match.winner = winner.id;
	match.endedBy = 'wipe-out';
	match.winReason = `${side.name}이(가) 포켓몬을 내보내지 못해 ${winner.name} 승리!`;
	pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
}

export function resolveTacticalVictoryCheck(match: TacticalMatchState) {
	if (match.winner) return;
	const p1Goal =
		match.p1.knockoutsScored >= match.p1.targetKnockouts || match.p1.prizes.length === 0;
	const p2Goal =
		match.p2.knockoutsScored >= match.p2.targetKnockouts || match.p2.prizes.length === 0;
	if (!p1Goal && !p2Goal) return updateRescue(match);

	let winnerSide: TacticalPlayerState;
	if (p1Goal && !p2Goal) {
		winnerSide = match.p1;
	} else if (p2Goal && !p1Goal) {
		winnerSide = match.p2;
	} else {
		const p1Alive = match.p1.frontRow.filter(Boolean).length;
		const p2Alive = match.p2.frontRow.filter(Boolean).length;
		if (match.p1.knockoutsScored !== match.p2.knockoutsScored) {
			winnerSide = match.p1.knockoutsScored > match.p2.knockoutsScored ? match.p1 : match.p2;
		} else if (p1Alive !== p2Alive) {
			winnerSide = p1Alive > p2Alive ? match.p1 : match.p2;
		} else {
			winnerSide = getTacticalPlayer(match, match.activePlayer);
		}
	}

	match.winner = winnerSide.id;
	match.endedBy = 'prizes';
	match.winReason =
		p1Goal && p2Goal
			? `양측 동시 목표 달성 타이브레이커 ▶ ${winnerSide.name} 최종 승리!`
			: `${winnerSide.name} 목표 프라이즈 ${winnerSide.targetKnockouts}장 전량 획득 승리!`;
	pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
}

export function destroyMonsterDirectly(
	match: TacticalMatchState,
	victimSide: TacticalPlayerState,
	slotIndex: number,
	scorer: TacticalPlayerState,
	reasonLabel: string,
	killerSlot?: TacticalMonsterSlot | null,
	deferVictoryCheck = false,
	zone: 'front' | 'bench' = 'front'
) {
	const row = zone === 'bench' ? victimSide.bench : victimSide.frontRow;
	const mon = row[slotIndex];
	if (!mon) return;
	const monName = mon.card.name;
	const wasFaceUp = !mon.faceDown;
	const monCard = mon.card;
	const isEx = monCard.name.endsWith(' ex') || monCard.subtypes.includes('ex');
	const prizeTake = isEx ? 2 : 1;

	victimSide.discard.push(...mon.evolvedFrom, monCard);
	victimSide.trashedEnergy += mon.attachedEnergies.length;
	row[slotIndex] = null;
	scorer.knockoutsScored += prizeTake;
	const taken = scorer.prizes.splice(0, prizeTake);
	scorer.hand.push(...taken);
	match.knockouts.push({
		id: `${mon.instanceId}-ko`,
		card: monCard,
		faceDown: mon.faceDown,
		owner: victimSide.id,
		zone,
		slotIndex,
		taker: scorer.id,
		prizes: taken
	});

	pushTacticalLog(
		match,
		scorer.id,
		`${reasonLabel} ▶ ${victimSide.name}의 '${monName}' 즉시 파괴! (제압 ${scorer.knockoutsScored}/${scorer.targetKnockouts})`,
		'ko'
	);

	// 유언(Last Wish) 특성 발동 — 앞면 상태에서 파괴되었을 때 발동
	if (wasFaceUp) {
		const wishSpecs = getActiveAbilitySpecs(monCard).filter((s) => s.kind === 'last-wish');
		const retaliationTarget = killerSlot && !killerSlot.faceDown ? killerSlot : firstAliveSlot(scorer);
		for (const spec of wishSpecs) {
			const wishNotes: string[] = [];
			if (spec.lastWishInflictStatus && retaliationTarget && !retaliationTarget.faceDown) {
				retaliationTarget.status = spec.lastWishInflictStatus;
				const meta = CONDITION_KO_META[spec.lastWishInflictStatus];
				wishNotes.push(`'${retaliationTarget.card.name}'에게 ${meta.icon}${meta.label} 부여`);
			}
			if (spec.lastWishCounterDamage && retaliationTarget) {
				retaliationTarget.damage += spec.lastWishCounterDamage;
				wishNotes.push(
					`'${retaliationTarget.faceDown ? '상대 포켓몬' : retaliationTarget.card.name}'에게 ${spec.lastWishCounterDamage} 반격 피해`
				);
			}
			if (spec.lastWishDrawCards && spec.lastWishDrawCards > 0) {
				const drawn = drawCards(victimSide, spec.lastWishDrawCards);
				if (drawn > 0) wishNotes.push(`내 덱에서 ${drawn}장 드로우`);
			}
			if (wishNotes.length > 0) {
				pushTacticalLog(
					match,
					victimSide.id,
					`🕯️ '${monName}' 유언 특성 [${spec.name}] 발동! (${wishNotes.join(' · ')})`,
					'trainer'
				);
			}
		}
	}

	if (!deferVictoryCheck) {
		sweepKnockouts(match, null);
		resolveTacticalVictoryCheck(match);
	}
}

export function sweepKnockouts(
	match: TacticalMatchState,
	killerSlot?: TacticalMonsterSlot | null
) {
	if (match.winner) return;
	// 비턴(수비) 진영 → 턴(공격) 진영 순으로 양측 기절 및 유언 연쇄를 모두 정산한 뒤 승리 판정(p1 고정 편향 제거)
	const defenderFirstOrder: PlayerId[] =
		match.activePlayer === 'p1' ? ['p2', 'p1'] : ['p1', 'p2'];

	for (let pass = 0; pass < 3; pass += 1) {
		let anyDestroyed = false;
		for (const victimId of defenderFirstOrder) {
			const victim = getTacticalPlayer(match, victimId);
			const scorer = getTacticalOpponent(match, victimId);
			for (let idx = 0; idx < 3; idx += 1) {
				const slot = victim.frontRow[idx];
				if (slot && slot.damage >= (slot.card.hp ?? 70)) {
					const killer = scorer.frontRow.includes(killerSlot ?? null) ? killerSlot : null;
					destroyMonsterDirectly(match, victim, idx, scorer, '데미지 한계 돌파 기절', killer, true);
					anyDestroyed = true;
				}
				const benched = victim.bench[idx];
				if (benched && benched.damage >= (benched.card.hp ?? 70)) {
					destroyMonsterDirectly(match, victim, idx, scorer, '대기 중 기절', null, true, 'bench');
					anyDestroyed = true;
				}
			}
		}
		if (!anyDestroyed) break;
	}

	resolveTacticalVictoryCheck(match);
}

/**
 * 뒷면 몬스터가 앞면으로 전환될 때(능동 반전 & 피격 리버스 공통) 무조건 플립 효과 발동
 */
export function triggerMonsterFlip(
	match: TacticalMatchState,
	ownerId: PlayerId,
	slotIndex: number,
	isActiveFlip: boolean
) {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const slot = owner.frontRow[slotIndex];
	if (!slot || !slot.faceDown) return;

	slot.faceDown = false;

	const flipId = slot.card.tactical.flipId;
	const monElem = slot.card.types?.[0] ?? 'Colorless';

	// 공유 필드 패시브 반응
	if (match.sharedField?.card.tactical.fieldId === 'field-emerald' && monElem === 'Grass') {
		slot.damage = Math.max(0, slot.damage - 20);
		slot.tempShield = Math.max(slot.tempShield, 15);
	}
	if (match.sharedField?.card.tactical.fieldId === 'field-cyber' && monElem === 'Lightning') {
		const oppTarget = firstAliveSlot(opp);
		if (oppTarget) oppTarget.damage += 15;
	}

	if (!flipId) {
		pushTacticalLog(match, ownerId, `🔄 '${slot.card.name}' 앞면 공개!`, 'rule');
		sweepKnockouts(match);
		return;
	}

	const modeTag = isActiveFlip ? '능동 반전 FLIP + 보너스!' : '피격 자동 리버스 FLIP!';
	let summary = '';

	switch (flipId) {
		case 'gastly-peek-seal': {
			const oppTrap = opp.trapRow.find((t) => t !== null);
			if (oppTrap) {
				oppTrap.revealed = true;
				oppTrap.sealedTurn = match.turnNumber;
				summary = `'${oppTrap.card.name}' 투시 & 이번 턴 발동 봉인`;
			} else {
				summary = '상대 세트 함정 없음 확인';
			}
			if (isActiveFlip) {
				const oppMon = opp.frontRow.find((m) => m && m.attachedEnergies.length > 0);
				if (oppMon) {
					oppMon.attachedEnergies.pop();
					opp.trashedEnergy += 1;
					summary += ' + 상대 에너지 1개 바운스!';
				}
			}
			break;
		}
		case 'kadabra-drain': {
			const richest = [...opp.frontRow]
				.filter((m): m is TacticalMonsterSlot => m !== null && m.attachedEnergies.length > 0)
				.sort((a, b) => b.attachedEnergies.length - a.attachedEnergies.length)[0];
			if (richest) {
				richest.attachedEnergies.pop();
				opp.trashedEnergy += 1;
				summary = `${richest.faceDown ? '뒷면 포켓몬' : richest.card.name}의 에너지 1개 파괴`;
			} else {
				summary = '파괴할 상대 에너지 없음';
			}
			if (isActiveFlip && drawCards(owner, 1) > 0) summary += ' + 1장 드로우!';
			break;
		}
		case 'voltorb-spark': {
			const target = firstAliveSlot(opp);
			if (target) {
				target.damage += 25;
				summary = `${target.faceDown ? '상대 매복 몬스터' : target.card.name}에게 25 감전 피해`;
				if (isActiveFlip) {
					target.overheatUntilTurn = match.turnNumber + 1;
					summary += ' + 1턴 오버히트 봉인!';
				}
			}
			break;
		}
		case 'electrode-emp': {
			let hits = 0;
			for (const m of opp.frontRow) {
				if (m) {
					m.damage += 15;
					hits += 1;
				}
			}
			summary = `상대 전열 ${hits}마리에 각각 15 광역 피해`;
			if (isActiveFlip) {
				slot.attachedEnergies.push('Lightning');
				summary += ' + 번개 에너지 1개 자가 충전!';
			}
			break;
		}
		case 'bulbasaur-spore': {
			for (const m of owner.frontRow) {
				if (m) {
					m.damage = Math.max(0, m.damage - 20);
					m.tempShield = Math.max(m.tempShield, 10);
				}
			}
			summary = '내 전열 전체 HP 20 회복 & 보호막 +10';
			if (isActiveFlip && drawCards(owner, 1) > 0) summary += ' + 1장 드로우!';
			break;
		}
		case 'psyduck-headache': {
			const target = firstAliveSlot(opp);
			if (target) target.damage += 20;
			const trap = opp.trapRow.find((t) => t !== null);
			if (trap) trap.sealedTurn = match.turnNumber;
			summary = '상대 20 피해 & 함정 1장 봉인';
			if (isActiveFlip) {
				slot.attachedEnergies.push('Water');
				summary += ' + 물 에너지 1개 충전!';
			}
			break;
		}
		case 'vulpix-wisp': {
			const target = firstAliveSlot(opp);
			if (target) {
				target.damage += 20;
				target.tempAttackPenalty += 20;
				summary = '상대 주력 20 화상 피해 & 공격력 -20';
			}
			if (isActiveFlip) {
				slot.attachedEnergies.push('Fire');
				summary += ' + 불꽃 에너지 1개 충전!';
			}
			break;
		}
		case 'diglett-ambush': {
			const weakest = [...opp.frontRow]
				.filter((m): m is TacticalMonsterSlot => m !== null)
				.sort((a, b) => (a.card.hp ?? 70) - a.damage - ((b.card.hp ?? 70) - b.damage))[0];
			if (weakest) {
				weakest.damage += 20;
				summary = `${weakest.faceDown ? '상대 매복 몬스터' : weakest.card.name}에게 20 급습 피해`;
			}
			if (isActiveFlip) {
				slot.tempShield = Math.max(slot.tempShield, 15);
				summary += ' + 다음 상대 턴 피해 -15 경감!';
			}
			break;
		}
		case 'meowth-payday': {
			const n = drawCards(owner, isActiveFlip ? 2 : 1);
			summary = `덱에서 카드 ${n}장 드로우!`;
			break;
		}
		case 'ditto-morph': {
			slot.damage = Math.max(0, slot.damage - 25);
			const target = firstAliveSlot(opp);
			if (target) target.damage += 25;
			summary = 'HP 25 회복 & 상대 25 반사 피해';
			if (isActiveFlip) {
				slot.attachedEnergies.push('Colorless');
				summary += ' + 무색 에너지 1개 충전!';
			}
			break;
		}
	}

	pushTacticalLog(match, ownerId, `🔄 [${modeTag}] ${slot.card.name}: ${summary}`, 'trainer');
	sweepKnockouts(match);
}
