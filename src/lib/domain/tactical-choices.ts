import { parseAttackBonusSpec, rollCoinFlips } from './attack-effects';
import { canPayAttackCost, type PlayerId } from './battle-engine';
import type { TacticalCard } from './tactical-catalog';
import { benchFirst, listOthers } from './tactical-attack-effects';
import { getTacticalOpponent, getTacticalPlayer } from './tactical-effects';
import type { TacticalMatchState, TacticalMonsterSlot, TacticalPlayerState } from './tactical-types';

/** 판 위의 자리 하나 */
export interface TacticalSpot {
	owner: PlayerId;
	zone: 'front' | 'bench' | 'trap';
	slotIndex: number;
}

type CardAttack = NonNullable<TacticalCard['attacks']>[number];

/** 공격하는 사람이 고른 것. 비어 있으면 규칙이 알아서 고른다 */
export interface AttackChoices {
	/** 복사해서 쓸 기술 */
	copied?: CardAttack;
	/** 고르기 전에 던진 동전 */
	coins?: boolean[];
	/** 아래는 고른 포켓몬의 instanceId */
	snipeId?: string;
	splashId?: string;
	switchId?: string;
	chargeIds?: string[];
	/** 맞는 쪽이 고른, 대신 나갈 포켓몬 */
	enemySwitchId?: string;
}

export interface SpotRequest {
	kind: 'spot';
	title: string;
	detail?: string;
	spots: TacticalSpot[];
	/** 동전을 이미 던졌으면 무를 수 없다 */
	cancellable: boolean;
	choose: (spot: TacticalSpot) => void;
}

export interface MoveRequest {
	kind: 'move';
	title: string;
	moves: { id: string; owner: string; attack: CardAttack; payable: boolean }[];
	cancellable: boolean;
	choose: (attack: CardAttack) => void;
}

export function getMonsterAt(match: TacticalMatchState, spot: TacticalSpot): TacticalMonsterSlot | null {
	const side = getTacticalPlayer(match, spot.owner);
	if (spot.zone === 'trap') return null;
	return (spot.zone === 'bench' ? side.bench : side.frontRow)[spot.slotIndex];
}

function spotsOf(side: TacticalPlayerState, zone: 'front' | 'bench'): TacticalSpot[] {
	return (zone === 'bench' ? side.bench : side.frontRow).flatMap((m, slotIndex) =>
		m ? [{ owner: side.id, zone, slotIndex }] : []
	);
}

/** 이 공격에서 아직 고르지 않은 것. 모두 정해졌으면 null */
export function nextAttackChoice(
	match: TacticalMatchState,
	attackerSlot: number,
	attackIndex: number,
	targetSlot: number,
	choices: AttackChoices
): SpotRequest | MoveRequest | null {
	const side = getTacticalPlayer(match, match.activePlayer);
	const opponent = getTacticalOpponent(match, match.activePlayer);
	const attacker = side.frontRow[attackerSlot];
	const attack = choices.copied ?? attacker?.card.attacks?.[attackIndex];
	const target = opponent.frontRow[targetSlot];
	if (!attacker || !attack || !target) return null;
	const bonus = parseAttackBonusSpec(attack.text, attack.damage);
	const cancellable = choices.coins === undefined;
	const idAt = (spot: TacticalSpot) => getMonsterAt(match, spot)!.instanceId;

	if (bonus.copyAttack && !choices.copied) {
		const moves = [...opponent.frontRow, ...opponent.bench].flatMap((mon) =>
			mon && !mon.faceDown
				? (mon.card.attacks ?? [])
						.filter((a) => !parseAttackBonusSpec(a.text, a.damage).copyAttack)
						.map((a) => ({
							id: `${mon.instanceId}-${a.name}`,
							owner: mon.card.name,
							attack: a,
							payable: canPayAttackCost(attacker.attachedEnergies, a.cost)
						}))
				: []
		);
		if (!moves.some((m) => m.payable)) return null;
		return {
			kind: 'move',
			title: '쓸 기술을 고르세요',
			moves,
			cancellable,
			choose: (picked) => (choices.copied = picked)
		};
	}
	if (bonus.snipe && !choices.snipeId) {
		const benched = spotsOf(opponent, 'bench');
		// 대기 포켓몬이 없으면 이미 고른 상대가 맞는다
		if (benched.length > 0) {
			return {
				kind: 'spot',
				title: `${attack.name}: 맞을 포켓몬을 고르세요`,
				spots: bonus.snipe === 'bench' ? benched : [...spotsOf(opponent, 'front'), ...benched],
				cancellable,
				choose: (spot) => (choices.snipeId = idAt(spot))
			};
		}
	}
	if (bonus.allySplash > 0 && !choices.splashId) {
		const spots = benchFirst(listOthers(side, attacker)).map(({ zone, slotIndex }) => ({
			owner: side.id,
			zone,
			slotIndex
		}));
		if (spots.length > 0) {
			return {
				kind: 'spot',
				title: `피해 ${bonus.allySplash}을 받을 내 포켓몬을 고르세요`,
				spots,
				cancellable,
				choose: (spot) => (choices.splashId = idAt(spot))
			};
		}
	}
	if (bonus.chargeEnergy?.to === 'ally') {
		const { element, perHead } = bonus.chargeEnergy;
		const spots = listChargeTargets(side, attacker, element).map(({ zone, slotIndex }) => ({
			owner: side.id,
			zone,
			slotIndex
		}));
		if (perHead) choices.coins ??= rollCoinFlips(bonus.coinFlips?.count ?? 1);
		const heads = choices.coins?.filter(Boolean).length ?? 0;
		const amount = perHead ? heads : 1;
		const picked = choices.chargeIds?.length ?? 0;
		if (spots.length > 0 && picked < amount) {
			return {
				kind: 'spot',
				title:
					amount > 1
						? `에너지를 붙일 포켓몬을 고르세요 (${picked + 1}/${amount})`
						: '에너지를 붙일 포켓몬을 고르세요',
				detail: perHead ? `동전 ${choices.coins!.length}번 중 앞면 ${heads}번` : undefined,
				spots,
				cancellable: choices.coins === undefined,
				choose: (spot) => (choices.chargeIds = [...(choices.chargeIds ?? []), idAt(spot)])
			};
		}
	}
	if (bonus.switchSelf && !choices.switchId) {
		const spots = spotsOf(side, 'bench');
		if (spots.length > 0) {
			return {
				kind: 'spot',
				title: '대신 나갈 포켓몬을 고르세요',
				spots,
				cancellable,
				choose: (spot) => (choices.switchId = idAt(spot))
			};
		}
	}
	return null;
}

export function listChargeTargets(side: TacticalPlayerState, attacker: TacticalMonsterSlot, element: string) {
	return benchFirst(
		listOthers(side, attacker).filter(({ mon }) => !mon.faceDown && mon.card.types?.includes(element))
	);
}

/** 상대를 억지로 바꾸는 기술이면 맞는 쪽이 고를 자리 */
export function getForcedSwitchSpots(match: TacticalMatchState, attack: CardAttack | undefined): TacticalSpot[] {
	if (!attack || !parseAttackBonusSpec(attack.text, attack.damage).switchEnemy) return [];
	return getExitSpots(match);
}

/** 함정이 노릴 자리. 고를 필요가 없는 함정이면 null */
export function getTrapSpots(
	match: TacticalMatchState,
	ownerId: PlayerId,
	card: TacticalCard,
	targetSlotIndex?: number
): { title: string; spots: TacticalSpot[] } | null {
	const owner = getTacticalPlayer(match, ownerId);
	const opponent = getTacticalOpponent(match, ownerId);
	switch (card.tactical.trapId) {
		case 'emergency-capsule':
			return { title: '에너지를 붙일 내 포켓몬을 고르세요', spots: spotsOf(owner, 'front') };
		case 'lunar-cloak':
			return {
				title: '회복하고 뒷면으로 돌아갈 내 포켓몬을 고르세요',
				spots: spotsOf(owner, 'front').filter((s) => !owner.frontRow[s.slotIndex]!.faceDown)
			};
		case 'ultra-judgment-bolt':
			return { title: '쓰러뜨릴 상대 포켓몬을 고르세요', spots: spotsOf(opponent, 'front') };
		case 'trap-jammer':
			return {
				title: '파괴할 상대 함정을 고르세요',
				spots: opponent.trapRow.flatMap((t, slotIndex) =>
					t ? [{ owner: opponent.id, zone: 'trap' as const, slotIndex }] : []
				)
			};
		case 'smoke-swap':
			return {
				title: '대신 맞을 내 포켓몬을 고르세요',
				spots: spotsOf(owner, 'front').filter((s) => s.slotIndex !== targetSlotIndex)
			};
		default:
			return null;
	}
}

export interface TrainerAim {
	title: string;
	/** 알아서 고를 때 먼저 고를 자리가 앞에 온다. 비어 있으면 쓸 수 없다 */
	spots: TacticalSpot[];
	/** 쓸 수 없는 이유 */
	missing: string;
}

/** 트레이너 카드를 쓸 자리. 대상이 없는 카드면 null */
export function getTrainerAim(match: TacticalMatchState, card: TacticalCard): TrainerAim | null {
	const side = getTacticalPlayer(match, match.activePlayer);
	const opponent = getTacticalOpponent(match, match.activePlayer);
	const pick = (
		owner: TacticalPlayerState,
		zones: ('front' | 'bench')[],
		fits: (mon: TacticalMonsterSlot) => boolean,
		score: (mon: TacticalMonsterSlot) => number = () => 0
	) =>
		zones
			.flatMap((zone) => spotsOf(owner, zone))
			.map((spot) => ({ spot, mon: getMonsterAt(match, spot)! }))
			.filter(({ mon }) => fits(mon))
			.sort((a, b) => score(b.mon) - score(a.mon))
			.map(({ spot }) => spot);
	const named = (...names: string[]) => (mon: TacticalMonsterSlot) =>
		!mon.faceDown && names.includes(mon.card.name);

	switch (card.name) {
		case '상처약':
		case '민화':
			return {
				title: `${card.name}: 회복할 포켓몬을 고르세요`,
				spots: pick(
					side,
					['front'],
					(m) => m.damage > 0 || (card.name === '민화' && m.status !== 'normal'),
					(m) => m.damage
				),
				missing: '회복할 포켓몬이 없습니다.'
			};
		case '이슬':
			return {
				title: '이슬: 물 에너지를 붙일 포켓몬을 고르세요',
				spots: pick(side, ['front'], (m) => !m.faceDown && Boolean(m.card.types?.includes('Water'))),
				missing: '앞면으로 출전한 물 포켓몬이 있어야 쓸 수 있습니다.'
			};
		case '웅':
			return {
				title: '웅: 격투 에너지를 붙일 포켓몬을 고르세요',
				spots: pick(side, ['front', 'bench'], named('딱구리', '롱스톤')),
				missing: '딱구리나 롱스톤이 있어야 쓸 수 있습니다.'
			};
		case '마티스': {
			const charged = side.bench.some((m) => m?.attachedEnergies.includes('Lightning'));
			return {
				title: '마티스: 번개 에너지를 모을 포켓몬을 고르세요',
				spots: charged ? pick(side, ['front'], named('라이츄', '붐볼', '에레브')) : [],
				missing: charged
					? '라이츄, 붐볼, 에레브 중 하나가 출전해 있어야 쓸 수 있습니다.'
					: '대기 포켓몬에게 번개 에너지가 있어야 쓸 수 있습니다.'
			};
		}
		case '독수':
			return {
				title: '독수: 손패로 되돌릴 포켓몬을 고르세요',
				spots: pick(
					side,
					['front'],
					(m) => named('질뻐기', '또도가스')(m) && hasOtherPokemon(side, m),
					(m) => m.damage
				),
				missing: '출전한 질뻐기나 또도가스가 있고, 다른 포켓몬이 남아야 쓸 수 있습니다.'
			};
		case '초련':
			return {
				title: '초련: 교체할 상대 포켓몬을 고르세요',
				spots: opponent.bench.some(Boolean)
					? pick(opponent, ['front'], (m) => !m.faceDown, (m) => m.attachedEnergies.length)
					: [],
				missing: '상대의 앞면 출전 포켓몬과 대기 포켓몬이 있어야 쓸 수 있습니다.'
			};
		default:
			return null;
	}
}

/** 이 포켓몬이 떠나도 내 포켓몬이 남는지 */
export function hasOtherPokemon(side: TacticalPlayerState, mon: TacticalMonsterSlot): boolean {
	return [...side.frontRow, ...side.bench].some((m) => m && m.instanceId !== mon.instanceId);
}

/** 상대 출전 포켓몬을 바꿀 때 대신 나올 수 있는 자리 */
export function getExitSpots(match: TacticalMatchState): TacticalSpot[] {
	return spotsOf(getTacticalOpponent(match, match.activePlayer), 'bench');
}

/** 내보낼 수 있는 포켓몬이 있는데 출전 존을 비우고 끝내려 하면 이유를 돌려준다 */
export function getEndTurnBlockReason(match: TacticalMatchState): string | null {
	const side = getTacticalPlayer(match, match.activePlayer);
	if (side.attackedThisTurn || side.summonedThisTurn) return null;
	if (side.frontRow.some(Boolean) || side.bench.some(Boolean)) return null;
	const canSummon = side.hand.some((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
	return canSummon ? '출전 존이 비어 있습니다. 포켓몬을 먼저 내보내세요.' : null;
}
