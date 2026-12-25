import type { TacticalSpot } from './tactical-choices';
import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import type { SpecialCondition } from './ability-effects';
import type { BattleLogItem, PlayerId } from './battle-engine';
import type { TacticalCard, TrapTier, TrapTrigger } from './tactical-catalog';
import type { BattleLeagueId } from './types';

export type TacticalArchetypeId = 'my-deck' | 'psychic-flip' | 'fire-blitz' | 'lightning-sweep';

export interface TacticalMonsterSlot {
	instanceId: string;
	slotIndex: number; // 0, 1, 2
	card: TacticalCard;
	evolvedFrom: TacticalCard[]; // 아래에 깔린 진화 전 카드
	faceDown: boolean;
	damage: number;
	status: SpecialCondition;
	attachedEnergies: string[];
	summonedTurn: number;
	evolvedThisTurn: boolean;
	overheatUntilTurn: number; // >= turnNumber 이면 고화력 기술 잠금
	tempAttackPenalty: number; // 이번 턴 공격력 감소치
	tempShield: number; // 이번 턴 받는 피해 경감치
	thornsDamage: number; // 피격 시 공격자에게 되돌려줄 가시 반격 피해
	attackLockTurn: number; // 이 턴에는 기술을 쓸 수 없다
	retreatLockTurn: number; // 이 턴에는 후퇴할 수 없다
	evadeTurn: number; // 이 턴에는 기술의 피해와 효과를 받지 않는다
	enteredFront: boolean; // 출전 존에 나온 적이 있는지. 등장 효과는 처음 한 번만
}

export interface TacticalTrapSlot {
	instanceId: string;
	slotIndex: number; // 0, 1, 2
	card: TacticalCard;
	setTurn: number; // setTurn === match.turnNumber 이면 첫 턴 발동 불가
	revealed: boolean; // 고오스 플립 등으로 투시 공개 여부
	sealedTurn: number; // === match.turnNumber 이면 발동 봉인
}

export interface TacticalSharedField {
	card: TacticalCard;
	owner: PlayerId;
	stadiumTheme: StadiumThemeId;
}

export interface TacticalChainPrompt {
	id: string;
	trigger: Exclude<TrapTrigger, 'free-chain'>; // 'on-attack' | 'on-summon'
	defender: PlayerId;
	availableTrapSlotIndices: number[];
	// 보류 중인 이벤트 컨텍스트
	attackerSlotIndex?: number;
	targetSlotIndex?: number;
	attackIndex?: number;
	summonedSlotIndex?: number;
}

export interface TacticalPlayerState {
	id: PlayerId;
	name: string;
	avatarEmoji: string;
	archetype: TacticalArchetypeId;
	deckCp: number;
	cpCap: number;
	knockoutsScored: number;
	targetKnockouts: number;
	frontRow: (TacticalMonsterSlot | null)[]; // 고정 길이 3
	bench: (TacticalMonsterSlot | null)[]; // 대기 자리. 고정 길이 3
	trapRow: (TacticalTrapSlot | null)[]; // 고정 길이 3
	hand: TacticalCard[];
	deck: TacticalCard[];
	prizes: TacticalCard[];
	discard: TacticalCard[];
	/** 전멸해서 다시 포켓몬을 내보내야 하는 동안의 남은 턴. 아니면 null */
	rescue: { turnsLeft: number; startedTurn: number } | null;
	trashedEnergy: number; // 포켓몬에게 붙어 있다가 버려진 에너지 수
	summonedThisTurn: boolean;
	energyAttachedThisTurn: boolean;
	supporterUsedThisTurn: boolean;
	fieldPlayedThisTurn: boolean;
	attackedThisTurn: boolean;
	retreatedThisTurn: boolean;
	retreatedInstanceId: string | null; // 이번 차례에 후퇴해 다시 출전할 수 없는 포켓몬
	supporterLockTurn: number; // 이 턴에는 서포트를 쓸 수 없다
	turnDamageBoost: number;
	fireDamageBoost: number;
	lastEmote?: string;
}

/** 기절 한 번의 기록. 화면이 기절과 프라이즈 이펙트를 그리는 데 쓴다 */
export interface TacticalKnockout {
	id: string;
	card: TacticalCard;
	faceDown: boolean;
	owner: PlayerId;
	zone: 'front' | 'bench';
	slotIndex: number;
	taker: PlayerId;
	prizes: TacticalCard[];
}

export interface TacticalTrapTarget {
	owner: PlayerId;
	zone: 'front' | 'trap';
	slotIndex: number;
	/** 함정이 준 피해 */
	damage?: number;
}

/** 함정 발동 한 번의 기록. 화면이 순서대로 이펙트를 그리는 데 쓴다 */
export interface TacticalTrapActivation {
	id: string;
	card: TacticalCard;
	owner: PlayerId;
	/** 발동한 함정이 있던 함정 존 번호 */
	slotIndex: number;
	/** 상대의 소환에 반응했으면 소환된 출전 존 번호 */
	summonedSlotIndex?: number;
	/** 효과를 받은 자리. 이펙트의 중심이 앞에 온다 */
	targets: TacticalTrapTarget[];
}

/** 서포트나 아이템을 쓴 기록. 화면이 효과를 받은 자리에 이펙트를 그리는 데 쓴다 */
export interface TacticalTrainerPlay {
	cardName: string;
	owner: PlayerId;
	/** 효과를 받은 포켓몬이 있던 자리 */
	targets: TacticalSpot[];
	/** 에너지가 나온 자리나 대신 나온 포켓몬이 있던 자리 */
	sources: TacticalSpot[];
	/** 대상 위에 띄울 숫자 */
	amount?: number;
	/** 이 카드로 덱에서 손패에 들어온 카드 */
	drawn: TacticalCard[];
	/** 이 카드 때문에 자리를 떠난 포켓몬 */
	leaving?: TacticalCard;
}

export interface TacticalMatchState {
	roomId: string;
	mode: 'online-sim' | 'local-pvp';
	leagueId: BattleLeagueId;
	deckSize: number;
	cpCap: number;
	targetKnockouts: number;
	turnNumber: number;
	activePlayer: PlayerId;
	firstPlayer: PlayerId;
	sharedField: TacticalSharedField | null;
	stadiumTheme?: string;
	pendingChain: TacticalChainPrompt | null;
	winner: PlayerId | null;
	winReason: string | null;
	/** 이긴 까닭. 결과 화면의 설명에 쓴다 */
	endedBy: 'prizes' | 'deck-out' | 'wipe-out' | 'time-out' | null;
	notice: { id: string; text: string } | null; // 화면에 짧게 띄울 안내
	p1: TacticalPlayerState;
	p2: TacticalPlayerState;
	logs: BattleLogItem[];
	knockouts: TacticalKnockout[]; // 이번 경기에서 기절한 순서
	trapActivations: TacticalTrapActivation[]; // 이번 경기에서 발동한 함정 순서
	trainerPlay: TacticalTrainerPlay | null; // 가장 최근에 쓴 서포트나 아이템
}

/** 전멸한 뒤 포켓몬을 다시 내보낼 수 있는 자기 턴 수 */
export const RESCUE_TURNS = 3;

export const TACTICAL_CP_CAPS: Record<BattleLeagueId, { cpCap: number; targetKos: number }> = {
	rookie20: { cpCap: 45, targetKos: 3 }
};

export function canActivateTrapNow(
	trap: TacticalTrapSlot | null,
	turnNumber: number
): { ok: boolean; reason?: string } {
	if (!trap) return { ok: false, reason: '빈 함정 슬롯입니다.' };
	if (trap.setTurn >= turnNumber) {
		return { ok: false, reason: '세트한 첫 턴에는 함정 카드를 발동할 수 없습니다.' };
	}
	if (trap.sealedTurn === turnNumber) {
		return { ok: false, reason: '이번 턴 플립 효과로 봉인된 함정입니다.' };
	}
	return { ok: true };
}

export function getTrapTierLabel(tier?: TrapTier): string {
	if (tier === 'ultra') return '👑 울트라';
	if (tier === 'rare') return '💎 레어';
	return '🛡️ 노말';
}
