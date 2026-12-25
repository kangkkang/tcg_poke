import {
	mapKoTypeLabel,
	resolveNaturalWeaknesses,
	synthesizeArchetypeAbility,
	type SpecialCondition
} from './ability-effects';
import { getCanonicalRebalancedCard } from './leveling-system';
import type { TcgCard } from './types';

export { resolveNaturalWeaknesses };

export type CombatArchetype = 'striker' | 'bastion' | 'executioner' | 'trickster' | 'engine';
export type StadiumResonanceTheme =
	| 'volcano'
	| 'abyss-colosseum'
	| 'cyber-thunder'
	| 'astral-shrine'
	| 'emerald-grove';

export interface CoinFlipSpec {
	count: number;
	damagePerHead: number;
	bonusOnHead: number;
	replaceBase: boolean;
	/** 뒷면이 나올 때까지 던진다 */
	untilTails?: boolean;
	/** 모두 앞면일 때만 추가 피해가 붙는다 */
	needsAllHeads?: boolean;
}

export interface AllyCountScalingSpec {
	element?: string;
	damagePerAlly: number;
	replaceBase: boolean;
}

export interface AttackBonusSpec {
	selfHeal: number;
	selfShield: number;
	enemyWeaken: number;
	ignoreShield: boolean;
	woundedTargetBonus: number;
	fullHpTargetBonus: number;
	selfWoundedBonus: number;
	discardSelfEnergy: number;
	overchargePerEnergy: number;
	drawCards: number;
	searchBasicCount: number;
	benchSplash: number;
	selfRecoil: number;
	thornsCounter: number;
	disruptEnemyEnergy: boolean;
	sealEnemyTrap: boolean;
	koBonusEnergy: boolean;
	enemyEnergyScaling: number;
	/** 공격한 포켓몬을 뺀 상대 포켓몬 전원에게 번진다 */
	splashAll: boolean;
	/** 내 다른 포켓몬 1마리가 받는 피해 */
	allySplash: number;
	/** 반동이 동전 뒷면일 때만 있다 */
	recoilOnTails: boolean;
	/** 버리는 에너지의 속성. 없으면 아무 속성이나 */
	discardSelfElement?: string;
	/** 아래 효과는 동전이 앞면일 때만 생긴다 */
	effectNeedsHead: boolean;
	lockEnemyAttack: boolean;
	lockEnemyRetreat: boolean;
	lockEnemySupporter: boolean;
	evadeNextTurn: boolean;
	trashEnemyEnergy: number;
	trashEnemyHand: number;
	/** 에너지존에서 붙이는 에너지. perHead면 앞면 수만큼 */
	chargeEnergy: { element: string; to: 'self' | 'ally'; perHead: boolean } | null;
	/** 덱에서 대기 자리로 부르는 포켓몬 이름 */
	callToBench: string | null;
	switchSelf: boolean;
	switchEnemy: boolean;
	returnEnemyToDeck: boolean;
	drainDamage: boolean;
	/** 비용을 치르고 남은 에너지가 있을 때의 추가 피해 */
	surplusEnergyBonus: { element: string; count: number; damage: number } | null;
	poisonedTargetBonus: number;
	/** 이름이 같은 내 다른 포켓몬 1마리마다의 추가 피해 */
	namedAllyBonus: { name: string; damage: number } | null;
	copyAttack: boolean;
	revealEnemyHand: boolean;
	/** 피해 칸이 비어 있고 설명글에만 적힌 피해 */
	textDamage: number;
	/** 맞을 상대를 대기 자리까지 포함해 고른다. bench면 대기 자리에서만 */
	snipe: 'any' | 'bench' | null;
	/** 상대 포켓몬을 무작위로 골라 피해를 주는 횟수 */
	randomHits: number;
	allyCountScaling: AllyCountScalingSpec | null;
	coinFlips: CoinFlipSpec | null;
	failOnTails: boolean;
	inflictStatus: Exclude<SpecialCondition, 'normal'> | null;
	statusRequiresCoinHead: boolean;
	resonanceTheme: StadiumResonanceTheme | null;
}

export interface ResonanceTriggerResult {
	active: boolean;
	label: string;
	bonusDamage: number;
	inflictStatus?: Exclude<SpecialCondition, 'normal'>;
	splashDamage: number;
	healAllies: number;
	drawCards: number;
	ignoreShield: boolean;
}

const ARCHETYPE_META: Record<CombatArchetype, { icon: string; label: string; summary: string }> = {
	striker: { icon: '⚡', label: '속공형', summary: '선제 기습 · 경량 연타' },
	bastion: { icon: '🛡️', label: '요새형', summary: '피해 경감 · 반격 가시' },
	executioner: { icon: '🩸', label: '집행자형', summary: '부상 추격 · 오버차지 처형' },
	trickster: { icon: '🔮', label: '교란형', summary: '상태이상 · 에너지/함정 봉인' },
	engine: { icon: '🌱', label: '지휘관형', summary: '전열 집결 · 개체수 공명' }
};

export function getArchetypeMeta(archetype: CombatArchetype) {
	return ARCHETYPE_META[archetype];
}

function hashCardSeed(input: string): number {
	let h = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return Math.abs(h);
}

export function classifyPokemonArchetype(card: TcgCard): CombatArchetype {
	const hp = card.hp ?? 70;
	const retreat = card.convertedRetreatCost ?? card.retreatCost?.length ?? 1;
	const isEx = card.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isEvolved = card.subtypes.some(
		(s) => s.includes('1진화') || s.includes('2진화') || s.includes('Stage')
	);
	const primaryType = card.types[0] || 'Colorless';
	const seed = hashCardSeed(card.id.split('#')[0] || card.name);

	// 기존 공격 텍스트가 있으면 실제 기술 성향을 우선 반영 (단, 지형 공명 부가 문구는 제외해 재분류 오염 방지)
	const combinedText = (card.attacks ?? [])
		.map((a) => `${a.name} ${(a.text ?? '').replace(/\[[^\]]*공명\].*$/g, '')}`)
		.join(' ');
	if (/받는\s*(?:피해|데미지)|반격|철벽|회복/.test(combinedText) && hp >= 80) return 'bastion';
	if (/독|화상|마비|잠듦|봉인|교란|다음\s*턴/.test(combinedText)) return 'trickster';
	if (/뽑는다|찾아|(?:벤치|전열|필드)의.*포켓몬의\s*수/.test(combinedText)) return 'engine';
	if (/무상처|선제|연타|돌격/.test(combinedText)) return 'striker';
	if (/입은\s*상태|오버차지|모두\s*트래쉬/.test(combinedText)) return 'executioner';

	if (!isEx && !isEvolved) {
		if (hp >= 90 || retreat >= 3) return 'bastion';
		if (hp <= 55 && retreat <= 1) return seed % 3 === 0 ? 'trickster' : 'striker';
	} else if (hp >= 150 || (retreat >= 3 && (primaryType === 'Metal' || primaryType === 'Water' || primaryType === 'Fighting'))) {
		return 'bastion';
	}

	const poolByType: Record<string, CombatArchetype[]> = {
		Fire: ['executioner', 'striker', 'trickster'],
		Water: ['bastion', 'engine', 'striker'],
		Grass: ['engine', 'bastion', 'trickster'],
		Lightning: ['striker', 'engine', 'trickster'],
		Psychic: ['trickster', 'executioner', 'engine'],
		Fighting: ['executioner', 'striker', 'bastion'],
		Darkness: ['trickster', 'executioner', 'striker'],
		Metal: ['bastion', 'executioner', 'engine'],
		Dragon: ['executioner', 'striker', 'bastion'],
		Colorless: ['engine', 'striker', 'trickster']
	};
	const candidates = poolByType[primaryType] ?? poolByType.Colorless;
	return candidates[seed % candidates.length];
}

export function rollCoinFlips(count: number): boolean[] {
	const safeCount = Math.max(1, Math.min(8, Math.round(count)));
	const out: boolean[] = [];
	for (let i = 0; i < safeCount; i += 1) {
		out.push(Math.random() >= 0.5);
	}
	return out;
}

export const RESONANCE_BY_TYPE: Record<
	string,
	{ theme: StadiumResonanceTheme; tag: string; desc: string }
> = {
	Fire: {
		theme: 'volcano',
		tag: '[화산 공명]',
		desc: '[화산 공명] 홍련섬 체육관에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
	},
	Fighting: {
		theme: 'volcano',
		tag: '[화산 공명]',
		desc: '[화산 공명] 홍련섬 체육관에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
	},
	Water: {
		theme: 'abyss-colosseum',
		tag: '[심해 공명]',
		desc: '[심해 공명] 블루시티 체육관에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
	},
	Metal: {
		theme: 'abyss-colosseum',
		tag: '[심해 공명]',
		desc: '[심해 공명] 블루시티 체육관에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
	},
	Lightning: {
		theme: 'cyber-thunder',
		tag: '[썬더 공명]',
		desc: '[썬더 공명] 갈색시티 체육관에서는 +10 추가 피해 및 50% 확률로 마비시킨다.'
	},
	Dragon: {
		theme: 'cyber-thunder',
		tag: '[썬더 공명]',
		desc: '[썬더 공명] 갈색시티 체육관에서는 +10 추가 피해 및 50% 확률로 마비시킨다.'
	},
	Psychic: {
		theme: 'astral-shrine',
		tag: '[성소 공명]',
		desc: '[성소 공명] 노랑시티 체육관에서는 +10 추가 피해, 상대 보호막 무시 및 카드를 1장 뽑는다.'
	},
	Darkness: {
		theme: 'astral-shrine',
		tag: '[성소 공명]',
		desc: '[성소 공명] 노랑시티 체육관에서는 +10 추가 피해, 상대 보호막 무시 및 카드를 1장 뽑는다.'
	},
	Grass: {
		theme: 'emerald-grove',
		tag: '[태고림 공명]',
		desc: '[태고림 공명] 무지개시티 체육관에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
	},
	Colorless: {
		theme: 'emerald-grove',
		tag: '[태고림 공명]',
		desc: '[태고림 공명] 무지개시티 체육관에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
	}
};

export function resolveResonanceEffect(
	resonanceTheme: StadiumResonanceTheme | null,
	activeStadiumTheme?: string | null
): ResonanceTriggerResult {
	const empty: ResonanceTriggerResult = {
		active: false,
		label: '',
		bonusDamage: 0,
		splashDamage: 0,
		healAllies: 0,
		drawCards: 0,
		ignoreShield: false
	};
	if (!resonanceTheme || !activeStadiumTheme || resonanceTheme !== activeStadiumTheme) {
		return empty;
	}
	switch (resonanceTheme) {
		case 'volcano':
			return {
				active: true,
				label: '🌋 화산 공명!',
				bonusDamage: 10,
				inflictStatus: Math.random() >= 0.5 ? 'burned' : undefined,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'abyss-colosseum':
			return {
				active: true,
				label: '🌊 심해 공명!',
				bonusDamage: 10,
				splashDamage: 15,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'cyber-thunder':
			return {
				active: true,
				label: '⚡ 썬더 공명!',
				bonusDamage: 10,
				inflictStatus: Math.random() >= 0.5 ? 'paralyzed' : undefined,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'astral-shrine':
			return {
				active: true,
				label: '🔮 성소 공명!',
				bonusDamage: 10,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 1,
				ignoreShield: true
			};
		case 'emerald-grove':
			return {
				active: true,
				label: '🌿 태고림 공명!',
				bonusDamage: 10,
				splashDamage: 0,
				healAllies: 15,
				drawCards: 0,
				ignoreShield: false
			};
	}
}

const KO_STATUS_MAP: Record<string, Exclude<SpecialCondition, 'normal'>> = {
	독: 'poisoned',
	화상: 'burned',
	마비: 'paralyzed',
	잠듦: 'asleep'
};

// 피해 미리보기가 화면을 그릴 때마다 부르므로 한 번 해석한 기술은 기억해 둔다
const attackSpecs = new Map<string, Readonly<AttackBonusSpec>>();

export function parseAttackBonusSpec(text?: string, rawDamage?: string): Readonly<AttackBonusSpec> {
	const key = `${rawDamage ?? ''}|${text ?? ''}`;
	let spec = attackSpecs.get(key);
	if (!spec) {
		spec = readAttackText(text, rawDamage);
		attackSpecs.set(key, spec);
	}
	return spec;
}

function readAttackText(text?: string, rawDamage?: string): AttackBonusSpec {
	const spec: AttackBonusSpec = {
		selfHeal: 0,
		selfShield: 0,
		enemyWeaken: 0,
		ignoreShield: false,
		woundedTargetBonus: 0,
		fullHpTargetBonus: 0,
		selfWoundedBonus: 0,
		discardSelfEnergy: 0,
		overchargePerEnergy: 0,
		drawCards: 0,
		searchBasicCount: 0,
		benchSplash: 0,
		selfRecoil: 0,
		thornsCounter: 0,
		disruptEnemyEnergy: false,
		sealEnemyTrap: false,
		koBonusEnergy: false,
		enemyEnergyScaling: 0,
		splashAll: false,
		allySplash: 0,
		recoilOnTails: false,
		effectNeedsHead: false,
		lockEnemyAttack: false,
		lockEnemyRetreat: false,
		lockEnemySupporter: false,
		evadeNextTurn: false,
		trashEnemyEnergy: 0,
		trashEnemyHand: 0,
		chargeEnergy: null,
		callToBench: null,
		switchSelf: false,
		switchEnemy: false,
		returnEnemyToDeck: false,
		drainDamage: false,
		surplusEnergyBonus: null,
		poisonedTargetBonus: 0,
		namedAllyBonus: null,
		copyAttack: false,
		revealEnemyHand: false,
		textDamage: 0,
		snipe: null,
		randomHits: 0,
		allyCountScaling: null,
		coinFlips: null,
		failOnTails: false,
		inflictStatus: null,
		statusRequiresCoinHead: false,
		resonanceTheme: null
	};
	if (!text) return spec;

	const isMultRaw = Boolean(rawDamage && /[×xX*]/.test(rawDamage));
	// 지형 공명 태그 이후의 조건부 텍스트가 평지 기본 효과(자힐·스플래시·방무 등)로 상시 발동하지 않도록 분리
	const baseText = text.replace(/\[(?:화산|심해|썬더|성소|태고림)\s*공명\].*$/g, '');

	// 1. 회복 / 방어막 / 약화 / 관통
	const healMatch = baseText.match(/HP를?\s*(\d+)\s*회복/);
	if (healMatch) spec.selfHeal = Number.parseInt(healMatch[1], 10) || 0;

	const shieldMatch = baseText.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄[인이]|경감|감소|적게|한다)/);
	if (shieldMatch) spec.selfShield = Number.parseInt(shieldMatch[1], 10) || 0;

	const weakenMatch =
		baseText.match(
			/상대(?:의)?\s*(?:배틀\s*)?포켓몬(?:이|의)?\s*(?:사용하는\s*기술의\s*|다음\s*(?:턴|차례)?\s*)(?:받는\s*기술의\s*)?(?:공격력|기술\s*피해|피해|데미지)를?\s*-?(\d+)\s*(?:감소|줄인)/
		) ??
		baseText.match(
			/이\s*기술을\s*받은\s*포켓몬이\s*사용하는\s*기술의\s*(?:피해|데미지)[는를]\s*-(\d+)/
		);
	if (weakenMatch) spec.enemyWeaken = Number.parseInt(weakenMatch[1], 10) || 0;

	if (/(?:보호막|방어막|효과)을?\s*(?:무시|계산하지\s*않)/.test(baseText)) {
		spec.ignoreShield = true;
	}

	// 2. 조건부 추뎀 (부상 대상 / 무상처 선제 / 자상 분노)
	const woundedTarget = baseText.match(
		/상대(?:의\s*배틀\s*포켓몬)?(?:가|이)\s*(?:이미\s*)?데미지를?\s*(?:입은\s*상태|받고\s*있)(?:라면|다면).*?\+?(\d+)/
	);
	if (woundedTarget) spec.woundedTargetBonus = Number.parseInt(woundedTarget[1], 10) || 0;

	const fullHpTarget = baseText.match(/상대가\s*무상처\s*상태라면\s*\+?(\d+)/);
	if (fullHpTarget) spec.fullHpTargetBonus = Number.parseInt(fullHpTarget[1], 10) || 0;

	const selfWounded = baseText.match(/이\s*포켓몬이\s*데미지를?\s*(?:입고|받고)\s*있다면.*?\+?(\d+)/);
	if (selfWounded) spec.selfWoundedBonus = Number.parseInt(selfWounded[1], 10) || 0;

	// 3. 에너지 트래쉬/트래시 & 오버차지(Overcharge)
	const overchargeMatch = baseText.match(/초과\s*에너지를?\s*모두\s*트래[쉬시]하고\s*장당\s*\+?(\d+)/);
	if (overchargeMatch) {
		spec.overchargePerEnergy = Number.parseInt(overchargeMatch[1], 10) || 25;
	} else if (/에너지를?\s*모두\s*트래[쉬시]/.test(baseText)) {
		spec.discardSelfEnergy = 99;
	} else {
		const discardMatch = baseText.match(/에너지를?\s*(\d+)개\s*트래[쉬시]/);
		if (discardMatch && !/상대의?\s*(?:배틀\s*)?포켓몬에서/.test(baseText)) {
			spec.discardSelfEnergy = Number.parseInt(discardMatch[1], 10) || 0;
			spec.discardSelfElement = mapKoTypeLabel(baseText.match(/\[([^\]]+)\]\s*에너지를?\s*\d+개\s*트래/)?.[1]);
		}
	}

	// 4. 드로우 / 서치 / 스플래시 / 반동(Recoil) / 반격가시 / 교란
	const drawMatch = baseText.match(/덱(?:에서|을)\s*(?:카드를\s*)?(\d+)장\s*뽑/);
	if (drawMatch) spec.drawCards = Number.parseInt(drawMatch[1], 10) || 0;

	const searchMatch = baseText.match(/기본\s*포켓몬을?\s*(?:랜덤으로\s*)?(\d+)장\s*(?:찾아|패로)/);
	if (searchMatch) spec.searchBasicCount = Number.parseInt(searchMatch[1], 10) || 0;

	const splashMatch = baseText.match(/(?:벤치|전열|다른\s*포켓몬).*?(\d+)\s*(?:스플래시\s*|파도\s*)?(?:피해|데미지)/);
	if (splashMatch && !/수\s*[×xX*]/.test(baseText)) {
		const damage = Number.parseInt(splashMatch[1], 10) || 0;
		if (/자신의\s*벤치/.test(baseText)) spec.allySplash = damage;
		else spec.benchSplash = damage;
		spec.splashAll = /포켓몬\s*전원/.test(baseText);
	}

	const recoilMatch = baseText.match(/이\s*포켓몬에게도\s*(\d+)\s*(?:데미지|피해)/);
	if (recoilMatch) spec.selfRecoil = Number.parseInt(recoilMatch[1], 10) || 0;
	spec.recoilOnTails = /뒷면이\s*나오면\s*이\s*포켓몬에게도/.test(baseText);

	const thornsMatch = baseText.match(/반격의\s*가시\s*(\d+)/);
	if (thornsMatch) spec.thornsCounter = Number.parseInt(thornsMatch[1], 10) || 0;

	if (/상대\s*(?:배틀\s*)?포켓몬의?\s*에너지를?\s*1개\s*(?:교란|트래[쉬시]|제거)/.test(baseText)) {
		spec.disruptEnemyEnergy = true;
	}
	if (/세트된?\s*함정.*?1턴\s*봉인/.test(baseText)) {
		spec.sealEnemyTrap = true;
	}
	if (/기절시키면.*?에너지\s*1개를?\s*(?:충전|부착)/.test(baseText)) {
		spec.koBonusEnergy = true;
	}

	// 5. 한국어 공식 원문: 벤치/전열 포켓몬 수 × N 데미지 (예: 피카츄 ex 일렉트릭서클)
	const allyCountMatch = baseText.match(
		/자신의\s*(?:벤치|전열|필드)의?\s*(?:(?:\[([^\]]+)\]|「([^」]+)」)\s*)?포켓몬의?\s*(?:개)?수\s*[×xX*]\s*(\d+)/
	);
	if (allyCountMatch) {
		const elem = mapKoTypeLabel(allyCountMatch[1] ?? allyCountMatch[2]);
		const perAlly = Number.parseInt(allyCountMatch[3], 10) || 20;
		const isAdd = /추가/.test(baseText) && !isMultRaw;
		spec.allyCountScaling = {
			element: elem,
			damagePerAlly: perAlly,
			replaceBase: !isAdd
		};
	}

	// 6. 한국어 공식 원문: 상대에게 붙어 있는 에너지 수/개수 × N 데미지 (예: 사이코키네시스 / 풀묶기)
	const enemyEnergyMatch = baseText.match(
		/상대(?:의)?\s*(?:배틀\s*)?포켓몬(?:에게\s*붙어\s*있는|의)\s*(?:(?:\[[^\]]+\]|「[^」]+」)\s*)?에너지의?\s*(?:개)?수\s*[×xX*]\s*(\d+)/
	);
	if (enemyEnergyMatch) {
		spec.enemyEnergyScaling = Number.parseInt(enemyEnergyMatch[1], 10) || 20;
	}

	// 피해 칸이 빈 기술: "1마리에게 50데미지", "랜덤으로 4번 선택 … × 50데미지"
	if (!rawDamage || !/\d/.test(rawDamage)) {
		const single = baseText.match(/상대의\s*(?:벤치\s*)?포켓몬\s*1마리에게\s*(\d+)\s*(?:데미지|피해)/);
		const random = baseText.match(/랜덤으로\s*(\d+)번\s*선택.*?[×xX*]\s*(\d+)\s*(?:데미지|피해)/);
		if (single) {
			spec.textDamage = Number.parseInt(single[1], 10);
			spec.snipe = /벤치/.test(single[0]) ? 'bench' : 'any';
			// 고른 상대에게 주는 피해이므로 다른 포켓몬에게 번지지 않는다
			spec.benchSplash = 0;
		} else if (random) {
			spec.randomHits = Number.parseInt(random[1], 10);
			spec.textDamage = Number.parseInt(random[2], 10);
		}
	}

	readExtraEffects(baseText, spec);

	// 7. 코인 토스 시스템 (멀티 코인 배율 / 단일 코인 추뎀 / 뒷면 실패)
	const multiCoinMatch = baseText.match(
		/동전을?\s*(\d+)번\s*던져서?\s*앞면(?:이\s*나온|의)?\s*수\s*[×xX*]\s*(\d+)/
	);
	const allHeadsMatch = baseText.match(
		/동전을?\s*(\d+)번\s*던져서\s*모두\s*앞면이\s*나오면\s*(\d+)\s*(?:데미지|피해)를?\s*추가/
	);
	const untilTailsMatch = baseText.match(
		/뒷면이\s*나올\s*때까지\s*동전을\s*던져서\s*앞면이\s*나온\s*수\s*[×xX*]\s*(\d+)/
	);
	if (allHeadsMatch) {
		spec.coinFlips = {
			count: Number.parseInt(allHeadsMatch[1], 10),
			damagePerHead: 0,
			bonusOnHead: Number.parseInt(allHeadsMatch[2], 10),
			replaceBase: false,
			needsAllHeads: true
		};
	} else if (untilTailsMatch) {
		spec.coinFlips = {
			count: 1,
			damagePerHead: Number.parseInt(untilTailsMatch[1], 10),
			bonusOnHead: 0,
			replaceBase: true,
			untilTails: true
		};
	} else if (spec.chargeEnergy?.perHead) {
		const count = Number.parseInt(baseText.match(/동전을\s*(\d+)번/)?.[1] ?? '1', 10);
		spec.coinFlips = { count, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
	} else if (multiCoinMatch) {
		const count = Number.parseInt(multiCoinMatch[1], 10) || 2;
		const perHead = Number.parseInt(multiCoinMatch[2], 10) || 20;
		const isAdd = /추가/.test(baseText) && !isMultRaw;
		spec.coinFlips = {
			count,
			damagePerHead: perHead,
			bonusOnHead: 0,
			replaceBase: !isAdd
		};
	} else if (/동전을?\s*(?:1번|한\s*번)?\s*던져서?/.test(baseText)) {
		const singleAddMatch = baseText.match(/앞면이\s*나오면\s*\+?(\d+)\s*(?:추가\s*)?(?:데미지|피해)/);
		const failTails = /뒷면이\s*나오면\s*이\s*기술은?\s*실패/.test(baseText);
		if (singleAddMatch) {
			spec.coinFlips = {
				count: 1,
				damagePerHead: 0,
				bonusOnHead: Number.parseInt(singleAddMatch[1], 10) || 20,
				replaceBase: false
			};
		} else if (failTails) {
			spec.failOnTails = true;
			spec.coinFlips = { count: 1, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
		} else if (spec.effectNeedsHead) {
			spec.coinFlips = { count: 1, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
		}
	}

	// 8. 상태이상 부여 (독 / 화상 / 마비 / 잠듦) — 공명 조건부 문장은 제외하고 기본 기술 텍스트 기준 판별
	const statusMatch = baseText.match(
		/상대(?:의)?\s*(?:배틀\s*)?포켓몬을?\s*(독|화상|마비|잠듦)(?:[과와]\s*(?:독|화상|마비|잠듦))?(?:으로|로|\s*상태로)?\s*만든다/
	);
	if (statusMatch) {
		spec.inflictStatus = KO_STATUS_MAP[statusMatch[1]] ?? null;
		if (/동전을?.*?던져서?\s*앞면이\s*나오면/.test(baseText)) {
			spec.statusRequiresCoinHead = true;
			if (!spec.coinFlips) {
				spec.coinFlips = { count: 1, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
			}
		}
	}

	// 9. 5대 스타디움 지형 공명 키워드
	if (/\[화산\s*공명\]/.test(text)) spec.resonanceTheme = 'volcano';
	else if (/\[심해\s*공명\]/.test(text)) spec.resonanceTheme = 'abyss-colosseum';
	else if (/\[썬더\s*공명\]/.test(text)) spec.resonanceTheme = 'cyber-thunder';
	else if (/\[성소\s*공명\]/.test(text)) spec.resonanceTheme = 'astral-shrine';
	else if (/\[태고림\s*공명\]/.test(text)) spec.resonanceTheme = 'emerald-grove';

	return spec;
}

/** 피해가 아닌 효과와 조건부 추가 피해를 읽는다 */
function readExtraEffects(text: string, spec: AttackBonusSpec) {
	const has = (pattern: RegExp) => pattern.test(text);
	const num = (value?: string) => Number.parseInt(value ?? '', 10) || 0;

	spec.lockEnemyAttack = has(/받은\s*포켓몬은\s*기술을\s*사용할\s*수\s*없다/);
	spec.lockEnemyRetreat = has(/받은\s*포켓몬은\s*후퇴할\s*수\s*없다/);
	spec.lockEnemySupporter = has(/상대는\s*패에서\s*서포트를\s*꺼내서\s*사용할\s*수\s*없다/);
	spec.evadeNextTurn = has(/이\s*포켓몬은\s*기술의\s*데미지나\s*효과를\s*받지\s*않는다/);
	spec.trashEnemyEnergy = num(text.match(/상대의?\s*배틀\s*포켓몬에서\s*에너지를\s*랜덤으로\s*(\d+)개/)?.[1]);
	spec.trashEnemyHand = num(text.match(/상대의\s*패에서\s*랜덤으로\s*(\d+)장\s*트래/)?.[1]);
	spec.callToBench = text.match(/덱에서\s*「([^」]+)」[를을]\s*랜덤으로\s*1장\s*벤치로/)?.[1] ?? null;
	spec.switchSelf = has(/이\s*포켓몬을\s*벤치\s*포켓몬과\s*교체/);
	spec.switchEnemy = has(/상대의\s*배틀\s*포켓몬을\s*벤치\s*포켓몬과\s*교체/);
	spec.returnEnemyToDeck = has(/상대의\s*배틀\s*포켓몬을\s*덱으로\s*되돌린다/);
	spec.drainDamage = has(/준\s*데미지만큼\s*이\s*포켓몬의\s*HP를\s*회복/);
	spec.poisonedTargetBonus = num(text.match(/포켓몬이\s*독이라면\s*(\d+)/)?.[1]);
	spec.copyAttack = has(/가지고\s*있는\s*기술을\s*1개\s*선택해서\s*이\s*기술로써\s*사용/);
	spec.revealEnemyHand = has(/상대의\s*패의\s*앞면을\s*모두\s*본다/);

	const charge = text.match(/에너지존에서\s*\[([^\]]+)\]\s*에너지를\s*1개\s*내보내\s*(이\s*포켓몬|벤치)/);
	const dance = text.match(/앞면이\s*나온\s*수만큼의\s*\[([^\]]+)\]\s*에너지를.*?벤치/);
	const element = mapKoTypeLabel((charge ?? dance)?.[1]);
	if (element) {
		spec.chargeEnergy = { element, to: charge?.[2].startsWith('이') ? 'self' : 'ally', perHead: !charge };
	}

	const surplus = text.match(/\[([^\]]+)\]\s*에너지\s*(\d+)개가\s*추가로\s*붙어\s*있다면\s*(\d+)/);
	if (surplus) {
		spec.surplusEnergyBonus = {
			element: mapKoTypeLabel(surplus[1]) ?? 'Colorless',
			count: num(surplus[2]),
			damage: num(surplus[3])
		};
	}
	const named = text.match(/자신의\s*벤치의\s*「([^」]+)」의\s*수\s*[×xX*]\s*(\d+)/);
	if (named) spec.namedAllyBonus = { name: named[1], damage: num(named[2]) };

	spec.effectNeedsHead =
		has(/동전을\s*1번\s*던져서\s*앞면이\s*나오면/) &&
		(spec.lockEnemyAttack ||
			spec.evadeNextTurn ||
			spec.trashEnemyEnergy > 0 ||
			spec.trashEnemyHand > 0 ||
			spec.returnEnemyToDeck);
}

const TYPE_QUICK_FLAVOR: Record<string, { prefix: string; finisher: string; status: string }> = {
	Fire: { prefix: '홍련', finisher: '플레어 드라이브', status: '화상' },
	Water: { prefix: '해류', finisher: '하이드로 스트림', status: '잠듦' },
	Grass: { prefix: '신록', finisher: '리프 템페스트', status: '독' },
	Lightning: { prefix: '뇌광', finisher: '볼트 임팩트', status: '마비' },
	Psychic: { prefix: '염동', finisher: '아스트랄 노바', status: '잠듦' },
	Fighting: { prefix: '강격', finisher: '그라운드 브레이커', status: '마비' },
	Darkness: { prefix: '암영', finisher: '나이트메어 팽', status: '독' },
	Metal: { prefix: '강철', finisher: '이지스 캐논', status: '마비' },
	Dragon: { prefix: '용성', finisher: '드래곤 브레스', status: '화상' },
	Colorless: { prefix: '질풍', finisher: '소닉 웨이브', status: '잠듦' }
};

function buildSynthesizedMoveset(
	primaryType: string,
	archetype: CombatArchetype,
	tier: 'basic-light' | 'basic-mid' | 'basic-heavy' | 'stage1' | 'apex',
	seed: number
): NonNullable<TcgCard['attacks']> {
	const flavor = TYPE_QUICK_FLAVOR[primaryType] ?? TYPE_QUICK_FLAVOR.Colorless;
	const resonance = RESONANCE_BY_TYPE[primaryType] ?? RESONANCE_BY_TYPE.Colorless;

	// 1기술 (전술 오프너) — 역할군 정체성 구현
	const quickCost =
		tier === 'apex' || tier === 'basic-heavy' ? [primaryType, 'Colorless'] : [primaryType];
	const baseQuick =
		tier === 'apex' ? 45 : tier === 'stage1' ? 30 : tier === 'basic-heavy' ? 35 : tier === 'basic-mid' ? 20 : 25;

	let quickAttack: NonNullable<TcgCard['attacks']>[number];
	switch (archetype) {
		case 'striker':
			if (seed % 2 === 0) {
				const perHead = Math.max(15, Math.round(baseQuick * 0.8 / 5) * 5);
				quickAttack = {
					name: `${flavor.prefix} 연타`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: `${perHead}×`,
					text: `동전을 2번 던져 앞면의 수 × ${perHead} 데미지를 준다.`
				};
			} else {
				quickAttack = {
					name: `${flavor.prefix} 선제기습`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: '상대가 무상처 상태라면 +15 추가 피해를 준다.'
				};
			}
			break;
		case 'bastion':
			quickAttack = {
				name: `${flavor.prefix} 철벽태세`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text:
					seed % 2 === 0
						? '다음 상대 턴에 받는 피해를 -15 줄이고 반격의 가시 10을 두른다.'
						: `이 포켓몬의 HP를 15 회복하고 받는 피해를 -10 줄인다.`
			};
			break;
		case 'executioner':
			quickAttack = {
				name: `${flavor.prefix} 급소추격`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text: '상대가 데미지를 입은 상태라면 +15 추가 피해를 준다.'
			};
			break;
		case 'trickster':
			if (seed % 3 === 0) {
				quickAttack = {
					name: `${flavor.prefix} 봉인파`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: '상대 세트된 함정 1장을 1턴 봉인하고 상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
				};
			} else if (seed % 3 === 1) {
				quickAttack = {
					name: `${flavor.prefix} 교란침`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: `동전을 1번 던져 앞면이 나오면 상대 포켓몬을 ${flavor.status} 상태로 만든다.`
				};
			} else {
				quickAttack = {
					name: `${flavor.prefix} 에너지해킹`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(10, baseQuick - 10)),
					text: '상대 포켓몬의 에너지를 1개 교란하여 제거한다.'
				};
			}
			break;
		case 'engine':
		default:
			quickAttack = {
				name: `${flavor.prefix} 집결신호`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text:
					seed % 2 === 0
						? '내 덱에서 기본 포켓몬을 1장 찾아 패로 가져온다.'
						: '내 덱에서 카드를 1장 뽑는다.'
			};
			break;
	}

	// 2기술 (주력 피니셔) — 지형 공명 / 오버차지 / 개체수 배율 / 멀티 코인 / 반동 폭딜 조합
	const heavyCost =
		tier === 'apex' || tier === 'basic-heavy'
			? [primaryType, primaryType, 'Colorless']
			: [primaryType, 'Colorless'];
	const baseHeavy =
		tier === 'apex' ? 105 : tier === 'stage1' ? 60 : tier === 'basic-heavy' ? 65 : tier === 'basic-mid' ? 40 : 45;

	let heavyAttack: NonNullable<TcgCard['attacks']>[number];
	const finisherVariant = seed % 4;

	if (archetype === 'executioner' && finisherVariant === 0) {
		const coreDmg = Math.max(30, baseHeavy - 10);
		heavyAttack = {
			name: `오버차지 ${flavor.finisher}`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: `${coreDmg}+`,
			text: '초과 에너지를 모두 트래쉬하고 장당 +25 추가 피해를 준다.'
		};
	} else if (archetype === 'engine' && finisherVariant === 1) {
		const baseUnison = tier === 'apex' ? 35 : tier === 'stage1' ? 20 : 15;
		const perAlly = tier === 'apex' ? 25 : tier === 'stage1' ? 15 : 10;
		heavyAttack = {
			name: `${flavor.prefix} 유니즌레이드`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: `${baseUnison}+`,
			text: `자신의 필드의 포켓몬의 수 × ${perAlly} 데미지를 추가한다.`
		};
	} else if (archetype === 'striker' && finisherVariant === 2) {
		const recoilBonus = tier === 'apex' ? 25 : 15;
		heavyAttack = {
			name: `돌격 ${flavor.finisher}`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: String(baseHeavy + recoilBonus),
			text: '이 포켓몬에게도 15 데미지를 준다.'
		};
	} else {
		// 기본은 5대 스타디움 지형 공명 피니셔!
		heavyAttack = {
			name: flavor.finisher,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: String(Math.max(35, baseHeavy - 5)),
			text: resonance.desc
		};
	}

	return [quickAttack, heavyAttack];
}

export function ensurePlayableBattleCard(raw: TcgCard): TcgCard {
	const canonical = getCanonicalRebalancedCard(raw.id);
	if (canonical) {
		const keepVariantHolo =
			raw.id.includes('__rev') || (raw.holo && raw.holo.tier > canonical.holo.tier);
		return {
			...canonical,
			id: raw.id,
			...(keepVariantHolo ? { rarity: raw.rarity, holo: raw.holo } : {})
		};
	}

	// 대전에서 포켓몬으로 바꾼 화석에는 기술과 특성을 지어 주지 않는다
	if (raw.subtypes.includes('화석')) return raw;
	if (raw.supertype !== 'Pokémon') {
		if (raw.supertype === 'Trainer' && !raw.trainerEffect) {
			return {
				...raw,
				trainerEffect: '내 덱에서 카드를 1장 뽑고 내 배틀 포켓몬의 HP를 20 회복한다.'
			};
		}
		return raw;
	}

	const primaryType = raw.types[0] || 'Colorless';
	const isEx = raw.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isStage2 = raw.subtypes.some((s) => s.includes('2진화') || s.includes('Stage 2'));
	const isStage1 = raw.subtypes.some((s) => s.includes('1진화') || s.includes('Stage 1'));

	const fallbackHp = isEx ? 140 : isStage2 ? 140 : isStage1 ? 90 : 70;
	const hp = raw.hp && raw.hp > 0 ? raw.hp : fallbackHp;

	const weaknesses = resolveNaturalWeaknesses(primaryType, raw.weaknesses, raw.name);

	const cardWithStats: TcgCard = {
		...raw,
		hp,
		weaknesses
	};

	const archetype = classifyPokemonArchetype(cardWithStats);
	const synthAbility = synthesizeArchetypeAbility(cardWithStats, archetype);
	const abilities =
		raw.abilities && raw.abilities.length > 0
			? raw.abilities
			: synthAbility
				? [synthAbility]
				: undefined;

	if (raw.attacks && raw.attacks.length > 0) {
		return {
			...cardWithStats,
			...(abilities ? { abilities } : {})
		};
	}

	const seed = hashCardSeed(raw.id.split('#')[0] || raw.name);
	const tier =
		isEx || isStage2
			? 'apex'
			: isStage1
				? 'stage1'
				: hp >= 90
					? 'basic-heavy'
					: hp <= 55
						? 'basic-light'
						: 'basic-mid';

	const synthesizedAttacks = buildSynthesizedMoveset(primaryType, archetype, tier, seed);

	return {
		...cardWithStats,
		...(abilities ? { abilities } : {}),
		attacks: synthesizedAttacks
	};
}
