import type { TrainerShaderId } from './trainer-shaders';

interface TrainerFx {
	shader: TrainerShaderId;
	/** target은 고른 포켓몬, row는 내 출전 존 전체, deck은 덱 위 */
	at: 'target' | 'row' | 'deck';
	/** 이펙트가 뻗는 곳. source는 에너지나 교대할 포켓몬이 있던 자리 */
	link?: 'source' | 'hand';
	/** 카드 이름 옆에 띄우는 짧은 설명 */
	summary: string;
	/** 카드를 뽑는 효과는 이펙트가 터질 때 손패로 날아온다 */
	drawDelayMs?: number;
}

const TRAINER_FX: Record<string, TrainerFx> = {
	몬스터볼: { shader: 'item-ball', at: 'deck', summary: '기본 포켓몬 1장', drawDelayMs: 640 },
	'박사의 연구': { shader: 'item-scan', at: 'deck', summary: '2장 뽑기', drawDelayMs: 520 },
	상처약: { shader: 'item-spray', at: 'target', summary: '체력 회복' },
	민화: { shader: 'item-petals', at: 'target', summary: '체력과 상태이상 회복' },
	이슬: { shader: 'item-dew', at: 'target', summary: '물 에너지 1개' },
	웅: { shader: 'item-rocks', at: 'target', summary: '격투 에너지 1개' },
	마티스: { shader: 'item-volt', at: 'target', link: 'source', summary: '번개 에너지 모으기' },
	강연: { shader: 'item-blaze', at: 'row', summary: '이번 턴 불꽃 피해 +30' },
	비주기: { shader: 'item-shadow', at: 'row', summary: '이번 턴 피해 +20' },
	초련: { shader: 'item-wind', at: 'target', link: 'source', summary: '상대 교체, 1장 뽑기', drawDelayMs: 680 },
	독수: { shader: 'item-smog', at: 'target', link: 'hand', summary: '포켓몬을 손패로' }
};

const OTHER_FX: TrainerFx = {
	shader: 'item-scan',
	at: 'deck',
	summary: '이번 턴 피해 +20, 1장 뽑기',
	drawDelayMs: 520
};

export const TRAINER_NAMES = Object.keys(TRAINER_FX);
export const getTrainerFx = (cardName: string) => TRAINER_FX[cardName] ?? OTHER_FX;

export const TRAINER_FX_MS = 1200;
/** 숫자가 뜨는 때 */
export const TRAINER_AMOUNT_AT_MS = 480;
