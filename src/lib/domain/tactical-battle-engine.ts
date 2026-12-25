import type { PlayerId } from './battle-engine';
import { LEAGUE_CONFIGS } from './leveling-system';
import { switchWithBench } from './tactical-attack-effects';
import { isTrueBasic, type TacticalCard } from './tactical-catalog';
import { getMonsterAt, getTrainerAim, hasOtherPokemon, type TacticalSpot } from './tactical-choices';
import { buildCustomTacticalDeck, buildTacticalArchetypeDeck } from './tactical-decks';
import {
	applyEnterOrEvolveAbilities,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	triggerMonsterFlip
} from './tactical-effects';
import { resolveTrapSlot } from './tactical-trap-effects';
import {
	canActivateTrapNow,
	TACTICAL_CP_CAPS,
	type TacticalArchetypeId,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState,
	type TacticalTrainerPlay
} from './tactical-types';
import type { BattleLeagueId, TcgCard } from './types';

let instSeq = 1;
function nextInst(prefix: string): string {
	instSeq += 1;
	return `${prefix}-${instSeq}`;
}

function shuffle<T>(arr: T[]): T[] {
	const copy = [...arr];
	for (let i = copy.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

export type MonsterZone = 'front' | 'bench';

function getZone(player: TacticalPlayerState, zone: MonsterZone) {
	return zone === 'bench' ? player.bench : player.frontRow;
}

export function createMonsterSlot(
	card: TacticalCard,
	slotIndex: number,
	faceDown: boolean,
	turnNumber: number
): TacticalMonsterSlot {
	return {
		instanceId: nextInst('tmon'),
		slotIndex,
		card,
		evolvedFrom: [],
		faceDown,
		damage: 0,
		status: 'normal',
		attachedEnergies: [],
		summonedTurn: turnNumber,
		evolvedThisTurn: false,
		overheatUntilTurn: 0,
		tempAttackPenalty: 0,
		tempShield: 0,
		thornsDamage: 0,
		attackLockTurn: 0,
		retreatLockTurn: 0,
		evadeTurn: 0,
		enteredFront: false
	};
}

function setupSide(
	id: PlayerId,
	name: string,
	avatarEmoji: string,
	archetype: TacticalArchetypeId,
	leagueId: BattleLeagueId,
	customDeck?: { cards: TcgCard[]; deckName: string }
): TacticalPlayerState {
	const built =
		customDeck && customDeck.cards.length > 0
			? buildCustomTacticalDeck(customDeck.cards, customDeck.deckName, leagueId)
			: buildTacticalArchetypeDeck(
					archetype === 'my-deck' ? 'psychic-flip' : archetype,
					leagueId
				);
	const { targetKos } = TACTICAL_CP_CAPS[leagueId];
	let pool = shuffle(built.cards);

	// 첫 차례에 내보낼 기본 포켓몬 1장을 손패에 넣어 준다
	const starterIdx = pool.findIndex(isTrueBasic);
	const starter = pool.splice(Math.max(0, starterIdx), 1)[0];
	// 첫 기본 포켓몬 앞쪽에는 비포켓몬 카드만 남아 있으므로 다시 섞어 손패 편향을 없앤다
	pool = shuffle(pool);
	const hand = shuffle([starter, ...pool.splice(0, 5)]);
	const prizes = pool.splice(0, targetKos);

	return {
		id,
		name,
		avatarEmoji,
		archetype,
		deckCp: built.totalCp,
		cpCap: built.cpCap,
		knockoutsScored: 0,
		targetKnockouts: targetKos,
		frontRow: [null, null, null],
		bench: [null, null, null],
		trapRow: [null, null, null],
		hand,
		deck: pool,
		prizes,
		discard: [],
		rescue: null,
		trashedEnergy: 0,
		summonedThisTurn: false,
		energyAttachedThisTurn: false,
		supporterUsedThisTurn: false,
		fieldPlayedThisTurn: false,
		attackedThisTurn: false,
		retreatedThisTurn: false,
		retreatedInstanceId: null,
		supporterLockTurn: 0,
		turnDamageBoost: 0,
		fireDamageBoost: 0
	};
}

// 새 매치마다 무작위로 만나는 상대
const TACTICAL_RIVALS: { archetype: TacticalArchetypeId; name: string; emoji: string }[] = [
	{ archetype: 'psychic-flip', name: '그린 (초능력 매복 AI)', emoji: '🔮' },
	{ archetype: 'fire-blitz', name: '블레이즈 (화산 속공 AI)', emoji: '🔥' },
	{ archetype: 'lightning-sweep', name: '볼트 (썬더 스윕 AI)', emoji: '⚡' }
];

function pickRandom<T>(list: readonly T[]): T {
	return list[Math.floor(Math.random() * list.length)];
}

export function createTacticalMatch(
	mode: 'online-sim' | 'local-pvp' = 'online-sim',
	leagueId: BattleLeagueId = 'rookie20',
	p1Archetype: TacticalArchetypeId = 'psychic-flip',
	customDeck?: { cards: TcgCard[]; deckName: string }
): TacticalMatchState {
	const cfg = LEAGUE_CONFIGS[leagueId];
	const { cpCap, targetKos } = TACTICAL_CP_CAPS[leagueId];
	const rival = pickRandom(TACTICAL_RIVALS);
	const oppArchetype: TacticalArchetypeId = rival.archetype;

	const useCustom = p1Archetype === 'my-deck' && customDeck && customDeck.cards.length > 0;
	const p1 = setupSide(
		'p1',
		'나 (트레이너)',
		'🧢',
		p1Archetype,
		leagueId,
		useCustom ? customDeck : undefined
	);
	const p2 = setupSide(
		'p2',
		mode === 'online-sim' ? rival.name : '상대 트레이너 (2P)',
		rival.emoji,
		oppArchetype,
		leagueId
	);

	// 동전 던지기 결과. 먼저 하는 쪽이 1장을 뽑고 시작한다
	const firstPlayer: PlayerId = Math.random() < 0.5 ? 'p1' : 'p2';
	drawCards(firstPlayer === 'p1' ? p1 : p2, 1);

	const match: TacticalMatchState = {
		roomId: `TAC-${Math.floor(1000 + Math.random() * 9000)}`,
		mode,
		leagueId,
		deckSize: cfg.deckSize,
		cpCap,
		targetKnockouts: targetKos,
		turnNumber: 1,
		activePlayer: firstPlayer,
		firstPlayer,
		sharedField: null,
		pendingChain: null,
		winner: null,
		winReason: null,
		endedBy: null,
		notice: null,
		p1,
		p2,
		logs: [],
		knockouts: [],
		trapActivations: [],
		trainerPlay: null
	};

	pushTacticalLog(
		match,
		'system',
		`🧠 택티컬 하이브리드 룰 개막 — 전열 3출전존(앞/뒷면) · 함정 3존(첫 턴 발동 불가, 개수 무제한) · 중앙 필드 존 · CP 상한 ${cpCap}`,
		'rule'
	);
	return match;
}

function findReadyTraps(
	defender: TacticalPlayerState,
	trigger: 'on-attack' | 'on-summon',
	turnNumber: number
): number[] {
	const indices: number[] = [];
	defender.trapRow.forEach((slot, idx) => {
		if (!slot) return;
		if (slot.card.tactical.trapTrigger !== trigger) return;
		if (canActivateTrapNow(slot, turnNumber).ok) indices.push(idx);
	});
	return indices;
}

/** 출전 존에 처음 나온 포켓몬의 등장 효과와 상대의 소환 반응 함정 */
function resolveFrontEntry(match: TacticalMatchState, slotIndex: number) {
	const me = getTacticalPlayer(match, match.activePlayer);
	const opp = getTacticalOpponent(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot || slot.enteredFront) return;
	slot.enteredFront = true;

	if (!slot.faceDown) {
		if (
			match.sharedField?.card.tactical.fieldId === 'field-emerald' &&
			slot.card.types?.includes('Grass')
		) {
			slot.tempShield = Math.max(slot.tempShield, 15);
		}
		applyEnterOrEvolveAbilities(match, me.id, slotIndex, 'on-enter');
	}

	// 상대 on-summon 함정 체인 체크
	const ready = findReadyTraps(opp, 'on-summon', match.turnNumber);
	if (ready.length > 0) {
		if (match.mode === 'online-sim' && opp.id === 'p2') {
			resolveTrapSlot(match, 'p2', ready[0], { summonedSlotIndex: slotIndex });
		} else {
			match.pendingChain = {
				id: nextInst('chain'),
				trigger: 'on-summon',
				defender: opp.id,
				availableTrapSlotIndices: ready,
				summonedSlotIndex: slotIndex
			};
		}
	}
}

/** 지금 차례인 쪽이 카드를 쓰거나 포켓몬을 옮길 수 없으면 이유를 돌려준다 */
function getActionBlockReason(match: TacticalMatchState): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	return getTacticalPlayer(match, match.activePlayer).attackedThisTurn
		? '공격한 뒤에는 함정만 놓을 수 있습니다.'
		: null;
}

export function summonTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	faceDown: boolean
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);

	if (me.summonedThisTurn) return '출전 존 소환은 한 턴에 1마리만 가능합니다.';
	if (slotIndex < 0 || slotIndex > 2 || me.frontRow[slotIndex] !== null) {
		return '비어 있는 출전 존(1~3번)을 선택해주세요.';
	}
	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const card = me.hand[cardIdx];
	if (card.supertype !== 'Pokémon' || card.evolvesFrom) {
		return '기본 포켓몬만 출전 존에 바로 소환할 수 있습니다.';
	}

	me.hand.splice(cardIdx, 1);
	me.frontRow[slotIndex] = createMonsterSlot(card, slotIndex, faceDown, match.turnNumber);
	me.summonedThisTurn = true;
	me.rescue = null;

	const label = faceDown ? '🎴 뒷면 매복 세트' : `⚔️ '${card.name}' 앞면 출격`;
	pushTacticalLog(match, me.id, `${slotIndex + 1}번 출전 존에 ${label}!`, 'rule');

	resolveFrontEntry(match, slotIndex);
	return null;
}

export function manualFlipMonster(match: TacticalMatchState, slotIndex: number): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot || !slot.faceDown) return '뒷면 상태인 포켓몬만 반전할 수 있습니다.';
	if (slot.summonedTurn >= match.turnNumber) {
		return '뒷면으로 세트한 당일 턴에는 직접 앞면으로 뒤집을 수 없습니다. (다음 내 턴부터 가능)';
	}
	triggerMonsterFlip(match, me.id, slotIndex, true);
	return null;
}

export function attachTacticalEnergy(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	zone: MonsterZone = 'front'
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	if (me.energyAttachedThisTurn) return '에너지는 한 턴에 1개만 부착할 수 있습니다.';
	const target = getZone(me, zone)[slotIndex];
	if (!target) return '에너지를 붙일 포켓몬 슬롯이 비어 있습니다.';

	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0 || me.hand[cardIdx].supertype !== 'Energy') return '유효한 에너지 카드가 아닙니다.';
	const energyCard = me.hand.splice(cardIdx, 1)[0];
	const elem = energyCard.types?.[0] ?? 'Colorless';

	target.attachedEnergies.push(elem);
	me.energyAttachedThisTurn = true;
	pushTacticalLog(
		match,
		me.id,
		`${zone === 'bench' ? '대기' : '출전'} ${slotIndex + 1} ${target.faceDown ? '뒷면 매복 몬스터(암호화 오브 +1)' : `'${target.card.name}'`}에 ${target.faceDown ? '에너지' : energyCard.name} 부착!`,
		'trainer'
	);
	return null;
}

export function setTacticalTrap(
	match: TacticalMatchState,
	handCardId: string,
	preferredSlot?: number
): string | null {
	// 공격한 뒤에도 놓을 수 있다. 상대 차례를 보고 준비하는 카드이기 때문이다
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0 || me.hand[cardIdx].tactical.kind !== 'trap') return '함정 카드가 아닙니다.';

	const slotIdx =
		preferredSlot !== undefined && me.trapRow[preferredSlot] === null
			? preferredSlot
			: me.trapRow.findIndex((s) => s === null);
	if (slotIdx < 0) return '함정 존 3칸이 모두 가득 찼습니다.';

	const trapCard = me.hand.splice(cardIdx, 1)[0];
	me.trapRow[slotIdx] = {
		instanceId: nextInst('trap'),
		slotIndex: slotIdx,
		card: trapCard,
		setTurn: match.turnNumber,
		revealed: false,
		sealedTurn: 0
	};
	pushTacticalLog(
		match,
		me.id,
		`후열 ${slotIdx + 1}번 함정 존에 카드를 뒷면 세트했습니다. (선공·후공 개수 제한 없음, 다음 턴부터 발동 가능)`,
		'rule'
	);
	return null;
}

export function activateFreeChainTrap(
	match: TacticalMatchState,
	ownerId: PlayerId,
	trapSlotIndex: number,
	chosenSlot?: number
): string | null {
	if (match.winner) return '이미 종료된 경기입니다.';
	if (match.pendingChain) return '상대 행동에 응답할 함정을 먼저 골라 주세요.';
	const owner = getTacticalPlayer(match, ownerId);
	const slot = owner.trapRow[trapSlotIndex];
	if (!slot) return '빈 함정 슬롯입니다.';
	if (slot.card.tactical.trapTrigger !== 'free-chain') {
		return '이 함정은 공격 선언 시 또는 상대 소환 시에만 체인 발동할 수 있습니다.';
	}
	const res = resolveTrapSlot(match, ownerId, trapSlotIndex, { chosenSlot });
	return res.activated ? null : (res.error ?? '발동 불가');
}

const isItemCard = (card: TacticalCard) =>
	Boolean(card.subtypes?.includes('아이템') || card.subtypes?.includes('Item'));

/** 서포트나 아이템을 지금 쓸 수 없으면 이유를 돌려준다 */
export function getTrainerBlockReason(match: TacticalMatchState, card: TacticalCard): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	if (!isItemCard(card) && me.supporterLockTurn === match.turnNumber) {
		return '상대 기술의 효과로 이번 차례에는 서포트를 쓸 수 없습니다.';
	}
	if (!isItemCard(card) && me.supporterUsedThisTurn) {
		return '서포트 카드는 한 턴에 1장만 사용할 수 있습니다.';
	}
	const aim = getTrainerAim(match, card);
	return aim && aim.spots.length === 0 ? aim.missing : null;
}

export function playTacticalFieldOrSupporter(
	match: TacticalMatchState,
	handCardId: string,
	/** 고른 자리. 없으면 알아서 고른다 */
	picked: { target?: TacticalSpot; exitId?: string } = {}
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const idx = me.hand.findIndex((c) => c.id === handCardId);
	if (idx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const card = me.hand[idx];

	if (card.tactical.kind === 'field') {
		if (me.fieldPlayedThisTurn) return '필드 카드는 한 턴에 1장만 발동할 수 있습니다.';
		me.hand.splice(idx, 1);
		if (match.sharedField) {
			const prevOwner = getTacticalPlayer(match, match.sharedField.owner);
			prevOwner.discard.push(match.sharedField.card);
		}
		match.sharedField = {
			card,
			owner: me.id,
			stadiumTheme: card.tactical.stadiumTheme ?? 'astral-shrine'
		};
		me.fieldPlayedThisTurn = true;
		pushTacticalLog(match, me.id, `🏟️ 중앙 필드 존에 '${card.name}' 발동! (환경 변경)`, 'trainer');
		return null;
	}

	if (card.supertype === 'Trainer') {
		const blocked = getTrainerBlockReason(match, card);
		if (blocked) return blocked;
		const aim = getTrainerAim(match, card);
		const spot = aim?.spots.find(
			(s) =>
				s.owner === picked.target?.owner &&
				s.zone === picked.target.zone &&
				s.slotIndex === picked.target.slotIndex
		);
		const targetSpot = aim && (spot ?? aim.spots[0]);
		const target = targetSpot && getMonsterAt(match, targetSpot);
		const facing = (type?: string) =>
			me.frontRow.flatMap((m, slotIndex) =>
				m && !m.faceDown && (!type || m.card.types?.includes(type))
					? [{ owner: me.id, zone: 'front' as const, slotIndex }]
					: []
			);
		const play: TacticalTrainerPlay = {
			cardName: card.name,
			owner: me.id,
			targets: targetSpot ? [targetSpot] : [],
			sources: [],
			drawn: [],
			leaving: ['독수', '초련'].includes(card.name) ? target?.card : undefined
		};
		const handBefore = me.hand.length - 1;
		match.trainerPlay = play;
		me.hand.splice(idx, 1);
		me.discard.push(card);
		if (!isItemCard(card)) {
			me.supporterUsedThisTurn = true;
		}

		if (card.name === '몬스터볼') {
			const basicIdx = me.deck.findIndex(isTrueBasic);
			if (basicIdx >= 0) {
				const [found] = me.deck.splice(basicIdx, 1);
				me.hand.push(found);
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 기본 포켓몬 '${found.name}' 서치!`, 'trainer');
			} else {
				drawCards(me, 1);
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 카드 1장 드로우!`, 'trainer');
			}
		} else if (card.name.includes('박사의 연구')) {
			drawCards(me, 2);
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 덱에서 2장 드로우!`, 'trainer');
		} else if (card.name === '강연') {
			me.fireDamageBoost += 30;
			play.targets = facing('Fire');
			play.amount = 30;
			pushTacticalLog(match, me.id, `🔥 서포트 '강연' 발동: 이번 턴 불꽃 포켓몬 기술 피해 +30!`, 'trainer');
		} else if (card.name === '비주기') {
			me.turnDamageBoost += 20;
			play.targets = facing();
			play.amount = 20;
			pushTacticalLog(match, me.id, `🕶️ 서포트 '비주기' 발동: 이번 턴 내 포켓몬 기술 피해 +20!`, 'trainer');
		} else if (target) {
			applyAimedTrainer(match, card, target, play, picked.exitId);
		} else {
			me.turnDamageBoost += 20;
			drawCards(me, 1);
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 공격력 +20 & 카드 1장 드로우!`, 'trainer');
		}
		if (card.name !== '독수') play.drawn = me.hand.slice(handBefore);
		return null;
	}
	return '이 카드는 직접 발동할 수 없습니다.';
}

/** 고른 포켓몬에게 쓰는 트레이너 카드의 효과 */
function applyAimedTrainer(
	match: TacticalMatchState,
	card: TacticalCard,
	target: TacticalMonsterSlot,
	play: TacticalTrainerPlay,
	exitId?: string
) {
	const me = getTacticalPlayer(match, match.activePlayer);
	const log = (text: string) => pushTacticalLog(match, me.id, `'${card.name}': ${text}`, 'trainer');
	switch (card.name) {
		case '상처약':
		case '민화': {
			const healed = card.name === '민화' ? 50 : 20;
			play.amount = Math.min(target.damage, healed);
			target.damage = Math.max(0, target.damage - healed);
			if (card.name === '민화') target.status = 'normal';
			return log(`체력 ${healed} 회복`);
		}
		case '이슬':
			target.attachedEnergies.push('Water');
			return log(`'${target.card.name}'에게 물 에너지 1개`);
		case '웅':
			target.attachedEnergies.push('Fighting');
			return log(`'${target.card.name}'에게 격투 에너지 1개`);
		case '마티스': {
			let moved = 0;
			for (const mon of me.bench) {
				if (!mon) continue;
				const rest = mon.attachedEnergies.filter((e) => e !== 'Lightning');
				if (rest.length < mon.attachedEnergies.length) {
					play.sources.push({ owner: me.id, zone: 'bench', slotIndex: me.bench.indexOf(mon) });
				}
				moved += mon.attachedEnergies.length - rest.length;
				mon.attachedEnergies = rest;
			}
			target.attachedEnergies.push(...Array<string>(moved).fill('Lightning'));
			return log(`'${target.card.name}'에게 번개 에너지 ${moved}개`);
		}
		case '독수':
			removeFromBoard(me, target);
			me.trashedEnergy += target.attachedEnergies.length;
			me.hand.push(...target.evolvedFrom, target.card);
			return log(`'${target.card.name}'을(를) 손패로`);
		case '초련': {
			const opponent = getTacticalOpponent(match, me.id);
			const entering = switchWithBench(match, opponent, target, exitId);
			const left = opponent.bench.findIndex((m) => m?.instanceId === target.instanceId);
			if (left >= 0) play.sources = [{ owner: opponent.id, zone: 'bench', slotIndex: left }];
			drawCards(me, 1);
			return log(`상대 '${target.card.name}' 대신 '${entering?.card.name}' 출전, 1장 뽑기`);
		}
	}
}

function removeFromBoard(side: TacticalPlayerState, mon: TacticalMonsterSlot) {
	for (const row of [side.frontRow, side.bench]) {
		const index = row.findIndex((m) => m?.instanceId === mon.instanceId);
		if (index >= 0) row[index] = null;
	}
}

/** 화석을 버린다. 기절이 아니라서 상대가 프라이즈를 가져가지 않는다 */
export function discardFossil(
	match: TacticalMatchState,
	zone: MonsterZone,
	slotIndex: number
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const mon = getZone(me, zone)[slotIndex];
	if (!mon?.card.tactical.fossil) return '화석만 버릴 수 있습니다.';
	if (!hasOtherPokemon(me, mon)) return '다른 포켓몬이 있어야 화석을 버릴 수 있습니다.';
	removeFromBoard(me, mon);
	me.trashedEnergy += mon.attachedEnergies.length;
	me.discard.push(mon.card);
	pushTacticalLog(match, me.id, `'${mon.card.name}'을(를) 버렸습니다.`, 'rule');
	return null;
}

export function evolveTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	zone: MonsterZone = 'front'
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = getZone(me, zone)[slotIndex];
	if (!slot || slot.faceDown) return '앞면 상태의 진화 전 포켓몬 슬롯을 선택해주세요.';
	if (slot.summonedTurn >= match.turnNumber || slot.evolvedThisTurn) {
		return '이번 턴에 소환했거나 이미 진화한 포켓몬은 진화할 수 없습니다.';
	}
	const idx = me.hand.findIndex((c) => c.id === handCardId);
	if (idx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const evoCard = me.hand[idx];
	if (evoCard.evolvesFrom !== slot.card.name) {
		return `'${evoCard.name}'은(는) '${evoCard.evolvesFrom}' 위에서만 진화할 수 있습니다.`;
	}
	me.hand.splice(idx, 1);
	slot.evolvedFrom.push(slot.card);
	slot.card = evoCard;
	slot.status = 'normal';
	slot.evolvedThisTurn = true;
	pushTacticalLog(match, me.id, `✨ ${zone === 'bench' ? '대기' : '출전'} ${slotIndex + 1} '${evoCard.name}' 진화!`, 'trainer');
	applyEnterOrEvolveAbilities(match, me.id, slotIndex, 'on-evolve', zone);
	return null;
}

export function getRetreatCost(card: TacticalCard): number {
	return card.convertedRetreatCost ?? card.retreatCost?.length ?? 1;
}

/** 대기 자리에 기본 포켓몬을 앞면으로 놓는다. 출전 존 소환과 횟수를 함께 센다 */
export function placeOnBench(
	match: TacticalMatchState,
	handCardId: string,
	benchIndex: number
): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	if (me.summonedThisTurn) return '소환은 출전 존과 대기 자리를 합쳐 한 턴에 1마리입니다.';
	if (benchIndex < 0 || benchIndex > 2 || me.bench[benchIndex] !== null) {
		return '비어 있는 대기 자리를 선택해주세요.';
	}
	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const card = me.hand[cardIdx];
	if (card.supertype !== 'Pokémon' || card.evolvesFrom) {
		return '기본 포켓몬만 대기 자리에 놓을 수 있습니다.';
	}
	me.hand.splice(cardIdx, 1);
	me.bench[benchIndex] = createMonsterSlot(card, benchIndex, false, match.turnNumber);
	me.summonedThisTurn = true;
	me.rescue = null;
	pushTacticalLog(match, me.id, `대기 ${benchIndex + 1}에 '${card.name}' 배치!`, 'rule');
	return null;
}

export function getDeployBlockReason(match: TacticalMatchState, benchIndex: number): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.bench[benchIndex];
	if (!slot) return '대기 중인 포켓몬이 없습니다.';
	if (slot.instanceId === me.retreatedInstanceId) {
		return '이번 턴에 후퇴한 포켓몬은 다시 출전할 수 없습니다.';
	}
	return null;
}

/** 대기 중인 포켓몬을 빈 출전 존으로 내보낸다 */
export function deployFromBench(
	match: TacticalMatchState,
	benchIndex: number,
	slotIndex: number
): string | null {
	const blocked = getDeployBlockReason(match, benchIndex);
	if (blocked) return blocked;
	const me = getTacticalPlayer(match, match.activePlayer);
	if (slotIndex < 0 || slotIndex > 2 || me.frontRow[slotIndex] !== null) {
		return '비어 있는 출전 존을 선택해주세요.';
	}
	const slot = me.bench[benchIndex]!;
	me.bench[benchIndex] = null;
	slot.slotIndex = slotIndex;
	me.frontRow[slotIndex] = slot;
	pushTacticalLog(match, me.id, `대기하던 '${slot.card.name}' 출전 ${slotIndex + 1}로 이동!`, 'rule');
	resolveFrontEntry(match, slotIndex);
	return null;
}

/** 후퇴할 수 없으면 이유를, 할 수 있으면 null을 돌려준다 */
export function getRetreatBlockReason(match: TacticalMatchState, slotIndex: number): string | null {
	const busy = getActionBlockReason(match);
	if (busy) return busy;
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot) return '후퇴할 포켓몬이 없습니다.';
	if (slot.card.tactical.fossil) return '화석은 후퇴할 수 없습니다.';
	if (me.retreatedThisTurn) return '후퇴는 한 턴에 1번만 가능합니다.';
	if (slot.faceDown) return '뒷면 포켓몬은 후퇴할 수 없습니다.';
	if (slot.status === 'asleep') return '잠듦 상태라 후퇴할 수 없습니다.';
	if (slot.status === 'paralyzed') return '마비 상태라 후퇴할 수 없습니다.';
	if (slot.retreatLockTurn === match.turnNumber) {
		return '상대 기술의 효과로 이번 차례에는 후퇴할 수 없습니다.';
	}
	const cost = getRetreatCost(slot.card);
	if (slot.attachedEnergies.length < cost) {
		return `후퇴하려면 붙은 에너지가 ${cost}개 필요합니다. (현재 ${slot.attachedEnergies.length}개)`;
	}
	if (![0, 1, 2].some((idx) => canRetreatTo(me, slotIndex, idx))) {
		return '출전 존이 비게 되어 후퇴할 수 없습니다. 교대할 포켓몬이 필요합니다.';
	}
	return null;
}

/** 빈자리로 옮기려면 출전 존에 다른 포켓몬이 남아야 한다. 교대는 언제나 가능하다 */
export function canRetreatTo(
	me: TacticalPlayerState,
	slotIndex: number,
	benchIndex: number
): boolean {
	if (me.bench[benchIndex]) return true;
	return me.frontRow.some((m, idx) => m !== null && idx !== slotIndex);
}

/** 출전 중인 포켓몬을 대기 자리로 옮긴다. 피해, 상태이상, 에너지는 그대로 유지된다 */
export function retreatTacticalMonster(
	match: TacticalMatchState,
	slotIndex: number,
	benchIndex: number
): string | null {
	const blocked = getRetreatBlockReason(match, slotIndex);
	if (blocked) return blocked;
	const me = getTacticalPlayer(match, match.activePlayer);
	if (benchIndex < 0 || benchIndex > 2) return '대기 자리를 선택해주세요.';
	if (!canRetreatTo(me, slotIndex, benchIndex)) {
		return '출전 존이 비게 됩니다. 교대할 포켓몬을 선택해주세요.';
	}
	const slot = me.frontRow[slotIndex]!;
	const replacement = me.bench[benchIndex];
	slot.slotIndex = benchIndex;
	me.bench[benchIndex] = slot;
	me.frontRow[slotIndex] = replacement;
	me.retreatedThisTurn = true;
	me.retreatedInstanceId = slot.instanceId;
	const text = replacement
		? `'${slot.card.name}' 후퇴, '${replacement.card.name}' 출전!`
		: `'${slot.card.name}' 후퇴!`;
	pushTacticalLog(match, me.id, text, 'rule');
	if (replacement) {
		replacement.slotIndex = slotIndex;
		resolveFrontEntry(match, slotIndex);
	}
	return null;
}
