import { canPayAttackCost, type PlayerId } from './battle-engine';
import { LEAGUE_CONFIGS } from './leveling-system';
import type { TacticalCard } from './tactical-catalog';
import { buildCustomTacticalDeck, buildTacticalArchetypeDeck } from './tactical-decks';
import {
	applyEnterOrEvolveAbilities,
	destroyMonsterDirectly,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import { resolveTrapSlot, type TrapResolutionOutcome } from './tactical-trap-effects';
import {
	canActivateTrapNow,
	TACTICAL_CP_CAPS,
	type TacticalArchetypeId,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState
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

function createMonsterSlot(
	card: TacticalCard,
	slotIndex: number,
	faceDown: boolean,
	turnNumber: number
): TacticalMonsterSlot {
	return {
		instanceId: nextInst('tmon'),
		slotIndex,
		card,
		faceDown,
		damage: 0,
		status: 'normal',
		attachedEnergies: [],
		summonedTurn: turnNumber,
		evolvedThisTurn: false,
		flippedOnce: false,
		overheatUntilTurn: 0,
		tempAttackPenalty: 0,
		tempShield: 0,
		thornsDamage: 0,
		enteredFront: false
	};
}

function setupSide(
	id: PlayerId,
	name: string,
	rankLabel: string,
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

	// 첫 출전 기본 몬스터 1장 확보 후 나머지 19장에서 순수 랜덤 셔플 순서대로 시작 손패 5장 · 프라이즈 분리
	const starterIdx = pool.findIndex(
		(c) => c.supertype === 'Pokémon' && !c.evolvesFrom
	);
	const starter = pool.splice(Math.max(0, starterIdx), 1)[0];

	// 첫 기본 포켓몬 앞쪽에는 비포켓몬 카드만 남아 있으므로 다시 섞어 손패 편향을 제거
	pool = shuffle(pool);
	const hand = pool.splice(0, 5);
	const prizes = pool.splice(0, targetKos);
	const frontRow: (TacticalMonsterSlot | null)[] = [
		createMonsterSlot(starter, 0, id === 'p2' && starter.tactical.kind === 'flip-monster', 0),
		null,
		null
	];
	frontRow[0]!.enteredFront = true;

	return {
		id,
		name,
		rankLabel,
		avatarEmoji,
		archetype,
		deckCp: built.totalCp,
		cpCap: built.cpCap,
		knockoutsScored: 0,
		targetKnockouts: targetKos,
		frontRow,
		bench: [null, null, null],
		trapRow: [null, null, null],
		hand,
		deck: pool,
		prizes,
		discard: [],
		summonedThisTurn: false,
		energyAttachedThisTurn: false,
		supporterUsedThisTurn: false,
		fieldPlayedThisTurn: false,
		attackedThisTurn: false,
		retreatedThisTurn: false,
		retreatedInstanceId: null,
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
		useCustom ? customDeck.deckName : `${cfg.badge} 전술가`,
		'🧢',
		p1Archetype,
		leagueId,
		useCustom ? customDeck : undefined
	);
	const p2 = setupSide(
		'p2',
		mode === 'online-sim' ? rival.name : '상대 트레이너 (2P)',
		'TACTICAL PRO',
		rival.emoji,
		oppArchetype,
		leagueId
	);

	// 1턴 시작 드로우 1장
	drawCards(p1, 1);

	const match: TacticalMatchState = {
		roomId: `TAC-${Math.floor(1000 + Math.random() * 9000)}`,
		mode,
		leagueId,
		deckSize: cfg.deckSize,
		cpCap,
		targetKnockouts: targetKos,
		turnNumber: 1,
		activePlayer: 'p1',
		firstPlayer: 'p1',
		sharedField: null,
		pendingChain: null,
		winner: null,
		winReason: null,
		lastBanner: `택티컬 실력전 개막! (${p1.deckCp}/${cpCap} CP · 목표 제압 ${targetKos})`,
		notice: null,
		rewardGranted: false,
		p1,
		p2,
		logs: [],
		knockouts: [],
		trapActivations: []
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
				headline: `⚡ 상대가 ${slotIndex + 1}번 존에 몬스터를 소환했습니다!`,
				detail: '세트해 둔 [소환 반응형 함정]을 지금 체인 발동하시겠습니까?',
				summonedSlotIndex: slotIndex
			};
		}
	}
}

export function summonTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	faceDown: boolean
): string | null {
	if (match.winner || match.pendingChain) return '현재 체인 처리 대기 중입니다.';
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

	const label = faceDown ? '🎴 뒷면 매복 세트' : `⚔️ '${card.name}' 앞면 출격`;
	match.lastBanner = `${me.name}: ${slotIndex + 1}번 존 ${label}!`;
	pushTacticalLog(match, me.id, `${slotIndex + 1}번 출전 존에 ${label}!`, 'rule');

	resolveFrontEntry(match, slotIndex);
	return null;
}

export function manualFlipMonster(match: TacticalMatchState, slotIndex: number): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
	match.lastBanner = `🪤 후열 ${slotIdx + 1}번 함정 존 세트 완료! (다음 턴부터 발동 가능)`;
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
	chosenEnemySlot?: number,
	chosenAllySlot?: number
): string | null {
	if (match.winner) return '이미 종료된 경기입니다.';
	const owner = getTacticalPlayer(match, ownerId);
	const slot = owner.trapRow[trapSlotIndex];
	if (!slot) return '빈 함정 슬롯입니다.';
	if (slot.card.tactical.trapTrigger !== 'free-chain') {
		return '이 함정은 공격 선언 시 또는 상대 소환 시에만 체인 발동할 수 있습니다.';
	}
	const res = resolveTrapSlot(match, ownerId, trapSlotIndex, {
		chosenEnemySlot,
		chosenAllySlot
	});
	return res.activated ? null : (res.error ?? '발동 불가');
}

export function playTacticalFieldOrSupporter(
	match: TacticalMatchState,
	handCardId: string
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
			playedTurn: match.turnNumber,
			stadiumTheme: card.tactical.stadiumTheme ?? 'astral-shrine'
		};
		me.fieldPlayedThisTurn = true;
		match.lastBanner = `🏟️ 공유 필드 전개: ${card.name}!`;
		pushTacticalLog(match, me.id, `🏟️ 중앙 필드 존에 '${card.name}' 발동! (환경 변경)`, 'trainer');
		return null;
	}

	if (card.supertype === 'Trainer') {
		const isItem = card.subtypes?.includes('아이템') || card.subtypes?.includes('Item');
		if (!isItem && me.supporterUsedThisTurn) {
			return '서포트 카드는 한 턴에 1장만 사용할 수 있습니다.';
		}
		me.hand.splice(idx, 1);
		me.discard.push(card);
		if (!isItem) {
			me.supporterUsedThisTurn = true;
		}

		if (card.name === '몬스터볼') {
			const basicIdx = me.deck.findIndex((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
			if (basicIdx >= 0) {
				const [found] = me.deck.splice(basicIdx, 1);
				me.hand.push(found);
				match.lastBanner = `🔴 아이템 '몬스터볼' 발동! ('${found.name}' 서치)`;
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 기본 포켓몬 '${found.name}' 서치!`, 'trainer');
			} else {
				drawCards(me, 1);
				match.lastBanner = `🔴 아이템 '몬스터볼' 발동! (덱에서 1장 드로우)`;
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 카드 1장 드로우!`, 'trainer');
			}
		} else if (card.name.includes('박사의 연구')) {
			drawCards(me, 2);
			match.lastBanner = `✨ '${card.name}' 발동! (덱에서 카드 2장 드로우)`;
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 덱에서 2장 드로우!`, 'trainer');
		} else if (card.name === '강연') {
			me.fireDamageBoost += 30;
			match.lastBanner = `🔥 서포트 '강연' 발동! (이번 턴 불꽃 포켓몬 공격 피해 +30)`;
			pushTacticalLog(match, me.id, `🔥 서포트 '강연' 발동: 이번 턴 불꽃 포켓몬 기술 피해 +30!`, 'trainer');
		} else if (card.name === '비주기') {
			me.turnDamageBoost += 20;
			match.lastBanner = `🕶️ 서포트 '비주기' 발동! (이번 턴 공격 피해 +20)`;
			pushTacticalLog(match, me.id, `🕶️ 서포트 '비주기' 발동: 이번 턴 내 포켓몬 기술 피해 +20!`, 'trainer');
		} else if (card.name === '초련') {
			const opp = getTacticalOpponent(match, match.activePlayer);
			const oppFront = opp.frontRow.filter((s): s is TacticalMonsterSlot => Boolean(s));
			oppFront.forEach((m) => {
				m.tempShield = 0;
			});
			const threat = [...oppFront].sort(
				(a, b) => b.attachedEnergies.length - a.attachedEnergies.length
			)[0];
			if (threat) {
				threat.tempAttackPenalty += 15;
			}
			drawCards(me, 1);
			match.lastBanner = `🌀 서포트 '초련' 발동! (상대 보호막 해제·교란 -15 & 1장 드로우)`;
			pushTacticalLog(
				match,
				me.id,
				`🌀 서포트 '초련' 발동: 상대 전열 보호막 해제·주력 공격력 -15 교란 및 1장 드로우!`,
				'trainer'
			);
		} else if (card.name === '이슬') {
			const target = me.frontRow.find((s) => s && !s.faceDown && s.card.types?.includes('Water')) ?? me.frontRow.find(Boolean);
			if (target) target.attachedEnergies.push('Water');
			match.lastBanner = `💧 서포트 '이슬' 발동! (전열 포켓몬에 물 에너지 +1 가속)`;
			pushTacticalLog(match, me.id, `💧 서포트 '이슬' 발동: 물 에너지 1개 즉시 가속 부착!`, 'trainer');
		} else if (card.name === '민화' || card.name === '상처약') {
			const healAmt = card.name === '민화' ? 50 : 20;
			const target =
				me.frontRow
					.filter((s): s is TacticalMonsterSlot => Boolean(s) && (s!.damage > 0 || (card.name === '민화' && s!.status !== 'normal')))
					.sort((a, b) => b.damage - a.damage)[0] ?? me.frontRow.find(Boolean);
			if (target) {
				target.damage = Math.max(0, target.damage - healAmt);
				if (card.name === '민화') target.status = 'normal';
			}
			match.lastBanner = `🌿 '${card.name}' 발동! (전열 포켓몬 HP +${healAmt} 회복${card.name === '민화' ? ' · 상태이상 치유' : ''})`;
			pushTacticalLog(
				match,
				me.id,
				`🌿 '${card.name}' 발동: 전열 포켓몬 HP ${healAmt} 회복${card.name === '민화' ? ' 및 상태이상 완전 회복' : ''}!`,
				'trainer'
			);
		} else {
			me.turnDamageBoost += 20;
			drawCards(me, 1);
			match.lastBanner = `✨ 서포트 '${card.name}' 발동! (이번 턴 피해 +20 & 1드로우)`;
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 공격력 +20 & 카드 1장 드로우!`, 'trainer');
		}
		return null;
	}
	return '이 카드는 직접 발동할 수 없습니다.';
}

export function evolveTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	zone: MonsterZone = 'front'
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
	slot.card = evoCard;
	slot.status = 'normal';
	slot.evolvedThisTurn = true;
	match.lastBanner = `✨ ${evoCard.name}(으)로 진화 완료!`;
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
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
	match.lastBanner = `${me.name}: '${card.name}' 대기!`;
	pushTacticalLog(match, me.id, `대기 ${benchIndex + 1}에 '${card.name}' 배치!`, 'rule');
	return null;
}

export function getDeployBlockReason(match: TacticalMatchState, benchIndex: number): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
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
	match.lastBanner = `${me.name}: '${slot.card.name}' 출전!`;
	pushTacticalLog(match, me.id, `대기하던 '${slot.card.name}' 출전 ${slotIndex + 1}로 이동!`, 'rule');
	resolveFrontEntry(match, slotIndex);
	return null;
}

/** 후퇴할 수 없으면 이유를, 할 수 있으면 null을 돌려준다 */
export function getRetreatBlockReason(match: TacticalMatchState, slotIndex: number): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot) return '후퇴할 포켓몬이 없습니다.';
	if (me.retreatedThisTurn) return '후퇴는 한 턴에 1번만 가능합니다.';
	if (me.attackedThisTurn) return '공격한 뒤에는 후퇴할 수 없습니다.';
	if (slot.faceDown) return '뒷면 포켓몬은 후퇴할 수 없습니다.';
	if (slot.status === 'asleep') return '잠듦 상태라 후퇴할 수 없습니다.';
	if (slot.status === 'paralyzed') return '마비 상태라 후퇴할 수 없습니다.';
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
	match.lastBanner = `${me.name}: ${text}`;
	pushTacticalLog(match, me.id, text, 'rule');
	if (replacement) {
		replacement.slotIndex = slotIndex;
		resolveFrontEntry(match, slotIndex);
	}
	return null;
}
