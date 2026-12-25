import type { TrainerEffectId } from './trainer-effects';

interface TrainerFx {
	effect: TrainerEffectId;
	/** 카드 이름 아래에 보여 주는 효과 설명 */
	summary: string;
	/** 효과가 끝나기까지 */
	ms: number;
	/** 숫자나 회복이 보이는 때 */
	hitMs?: number;
	/** 뽑은 카드가 손패로 날아가기 시작하는 때 */
	drawMs?: number;
	/** 뽑은 카드를 가운데에서 먼저 보여 준다 */
	reveal?: 'search' | 'draw';
	/** 자리를 떠나는 포켓몬이 이펙트에 가려진 뒤 사라지게 한다 */
	leaves?: boolean;
}

const TRAINER_FX: Record<string, TrainerFx> = {
	몬스터볼: { effect: 'search', summary: '덱에서 기본 포켓몬 1장을 찾아 손패로 가져와요', ms: 2150, drawMs: 1760, reveal: 'search' },
	'박사의 연구': { effect: 'draw', summary: '덱에서 카드 2장을 뽑아요', ms: 1750, drawMs: 1250, reveal: 'draw' },
	상처약: { effect: 'heal', summary: '포켓몬 1마리의 체력을 20 회복해요', ms: 1450, hitMs: 420 },
	민화: { effect: 'petals', summary: '체력을 50 회복하고 상태이상을 풀어요', ms: 1600, hitMs: 620 },
	이슬: { effect: 'water', summary: '물 포켓몬에게 물 에너지 1개를 붙여요', ms: 1650 },
	웅: { effect: 'rocks', summary: '롱스톤이나 딱구리에게 격투 에너지 1개를 붙여요', ms: 1550 },
	마티스: { effect: 'volt', summary: '대기 포켓몬의 번개 에너지를 모두 옮겨 붙여요', ms: 1500 },
	강연: { effect: 'blaze', summary: '이번 턴 불꽃 포켓몬의 기술 피해가 30 늘어요', ms: 1750, hitMs: 760 },
	비주기: { effect: 'shadow', summary: '이번 턴 내 포켓몬의 기술 피해가 20 늘어요', ms: 1650, hitMs: 640 },
	초련: { effect: 'swap', summary: '상대 포켓몬을 대기 포켓몬과 바꾸고 1장을 뽑아요', ms: 1600, drawMs: 1000, leaves: true },
	독수: { effect: 'smog', summary: '질뻐기나 또도가스를 손패로 되돌려요', ms: 1600, leaves: true }
};

const OTHER_FX: TrainerFx = {
	effect: 'draw',
	summary: '이번 턴 기술 피해가 20 늘고 1장을 뽑아요',
	ms: 1750,
	drawMs: 1250,
	reveal: 'draw'
};

export const TRAINER_NAMES = Object.keys(TRAINER_FX);
export const getTrainerFx = (cardName: string) => TRAINER_FX[cardName] ?? OTHER_FX;

/** 카드가 뒤집혀 열리는 시간. 이동안에는 아직 효과가 일어나지 않는다 */
export const TRAINER_OPEN_MS = 780;
export const FOSSIL_FX_MS = 1300;
