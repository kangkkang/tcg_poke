import type { CardAbility, TcgCard } from './types';

export type SpecialCondition = 'normal' | 'poisoned' | 'burned' | 'paralyzed' | 'asleep';

export interface ParsedAbilitySpec {
	name: string;
	kind: 'aura' | 'on-enter' | 'on-evolve' | 'last-wish';
	auraAllyDamageBoost?: { element?: string; amount: number };
	auraQuickMoveBoost?: number;
	auraSelfShield?: number;
	auraRetreatDiscount?: number;
	enterHealAllies?: number;
	enterPeekTrap?: boolean;
	enterAttachSelfEnergy?: boolean;
	lastWishInflictStatus?: Exclude<SpecialCondition, 'normal'>;
	lastWishCounterDamage?: number;
	lastWishDrawCards?: number;
}

const KO_TYPE_TO_EN: Record<string, string> = {
	불꽃: 'Fire',
	물: 'Water',
	풀: 'Grass',
	번개: 'Lightning',
	초: 'Psychic',
	격투: 'Fighting',
	악: 'Darkness',
	강철: 'Metal',
	드래곤: 'Dragon',
	무색: 'Colorless'
};

export function mapKoTypeLabel(koLabel?: string): string | undefined {
	if (!koLabel) return undefined;
	const trimmed = koLabel.trim();
	return KO_TYPE_TO_EN[trimmed] ?? trimmed;
}

/**
 * 카드의 공식/커스텀 특성(Ability) 텍스트를 전투 엔진 실행 스펙으로 컴파일합니다.
 */
function parseCardAbilitySpec(ability?: CardAbility): ParsedAbilitySpec | null {
	if (!ability || !ability.text) return null;
	const text = ability.text;

	// 1. 유언(기절 시 발동) 특성
	if (/기절(?:할\s*때|했을\s*때|하면)/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'last-wish' };
		const dmgMatch = text.match(/(\d+)\s*(?:데미지|피해)/);
		if (dmgMatch) spec.lastWishCounterDamage = Number.parseInt(dmgMatch[1], 10) || 15;
		if (/화상/.test(text)) spec.lastWishInflictStatus = 'burned';
		else if (/독/.test(text)) spec.lastWishInflictStatus = 'poisoned';
		else if (/마비/.test(text)) spec.lastWishInflictStatus = 'paralyzed';
		const drawMatch = text.match(/(\d+)장\s*뽑/);
		if (drawMatch) spec.lastWishDrawCards = Number.parseInt(drawMatch[1], 10) || 1;
		return spec;
	}

	// 2. 진화 시 1회 발동 특성
	if (/진화시켰을\s*때|진화할\s*때/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'on-evolve' };
		if (/투시|공개|확인/.test(text)) spec.enterPeekTrap = true;
		const healMatch = text.match(/HP를?\s*(\d+)\s*회복/);
		if (healMatch) spec.enterHealAllies = Number.parseInt(healMatch[1], 10) || 15;
		if (/에너지.*?(?:붙인다|부착)/.test(text)) spec.enterAttachSelfEnergy = true;
		return spec;
	}

	// 3. 소환/등장 시 1회 발동 특성
	if (/출전시켰을\s*때|필드에\s*내보냈을\s*때|등장했을\s*때/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'on-enter' };
		if (/투시|공개|확인/.test(text)) spec.enterPeekTrap = true;
		const healMatch = text.match(/HP를?\s*(\d+)\s*회복/);
		if (healMatch) spec.enterHealAllies = Number.parseInt(healMatch[1], 10) || 15;
		if (/에너지.*?(?:붙인다|부착)/.test(text)) spec.enterAttachSelfEnergy = true;
		return spec;
	}

	// 4. 상시 오라 / 공식 지속 특성 폴백
	const spec: ParsedAbilitySpec = { name: ability.name, kind: 'aura' };
	const boostMatch = !/1에너지\s*기술/.test(text)
		? text.match(/(?:\[([^\]]+)\]\s*포켓몬.*?)?기술\s*(?:피해|데미지)를?\s*\+(\d+)/)
		: null;
	if (boostMatch) {
		spec.auraAllyDamageBoost = {
			element: mapKoTypeLabel(boostMatch[1]),
			amount: Number.parseInt(boostMatch[2], 10) || 10
		};
	}
	const reduceMatch = text.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄인|감소|적게)/);
	if (reduceMatch) {
		spec.auraSelfShield = Number.parseInt(reduceMatch[1], 10) || 10;
	}
	if (/후퇴.*?(?:없어진다|0이\s*된다|-1)/.test(text)) {
		spec.auraRetreatDiscount = 1;
		// 택티컬 아레나(후퇴 개념 없음)에서도 기동형 오라가 유의미한 가치를 갖도록 1에너지 속공 보너스 지원
		const quickMatch = text.match(/1에너지\s*기술\s*(?:피해|데미지)를?\s*\+(\d+)/);
		spec.auraQuickMoveBoost = quickMatch ? Number.parseInt(quickMatch[1], 10) || 5 : 5;
	} else {
		const quickOnlyMatch = text.match(/1에너지\s*기술\s*(?:피해|데미지)를?\s*\+(\d+)/);
		if (quickOnlyMatch) {
			spec.auraQuickMoveBoost = Number.parseInt(quickOnlyMatch[1], 10) || 5;
		}
	}
	// 공식 회복형 특성(예: 이상해꽃/버터플 등 차례마다 회복) → 상시 방어막 +10 오라로 등가 변환
	if (
		!spec.auraAllyDamageBoost &&
		!spec.auraSelfShield &&
		!spec.auraRetreatDiscount &&
		/회복/.test(text)
	) {
		spec.auraSelfShield = 10;
	}
	// 공식 에너지 부스트형 특성(예: 가디안 그림자 등) → 주력 속성 공격력 +10 오라로 등가 변환
	if (
		!spec.auraAllyDamageBoost &&
		!spec.auraSelfShield &&
		!spec.auraRetreatDiscount &&
		/에너지.*?(?:붙인다|가속)/.test(text)
	) {
		const elemMatch = text.match(/\[([^\]]+)\]\s*에너지/);
		spec.auraAllyDamageBoost = {
			element: mapKoTypeLabel(elemMatch?.[1]),
			amount: 10
		};
	}

	return spec;
}

// 같은 문장을 턴마다 다시 해석하지 않게 기억해 둔다. 받은 쪽에서 내용을 바꾸면 안 된다
const abilitySpecs = new Map<string, ParsedAbilitySpec | null>();

export function getActiveAbilitySpecs(card: TcgCard): readonly Readonly<ParsedAbilitySpec>[] {
	return (card.abilities ?? []).flatMap((ability) => {
		const key = `${ability.name}|${ability.text}`;
		let spec = abilitySpecs.get(key);
		if (spec === undefined) {
			spec = parseCardAbilitySpec(ability);
			abilitySpecs.set(key, spec);
		}
		return spec ?? [];
	});
}

const ELEMENT_KO_LABEL: Record<string, string> = {
	Fire: '불꽃',
	Water: '물',
	Grass: '풀',
	Lightning: '번개',
	Psychic: '초',
	Fighting: '격투',
	Darkness: '악',
	Metal: '강철',
	Dragon: '드래곤',
	Colorless: '무색'
};

function hashSeed(input: string): number {
	let h = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return Math.abs(h);
}

/**
 * 진화/ex 포켓몬 또는 특수 역할군 포켓몬에 고유 패시브·유언·진화 특성을 결정론적으로 합성합니다.
 */
export function synthesizeArchetypeAbility(
	card: TcgCard,
	archetype: 'striker' | 'bastion' | 'executioner' | 'trickster' | 'engine'
): CardAbility | null {
	if (card.abilities && card.abilities.length > 0) return card.abilities[0];
	const isEx = card.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isStage2 = card.subtypes.some((s) => s.includes('2진화') || s.includes('Stage 2'));
	const isStage1 = card.subtypes.some((s) => s.includes('1진화') || s.includes('Stage 1'));
	const seed = hashSeed(card.id.split('#')[0]);

	// 기본 비-ex 포켓몬은 약 35%의 전술 특화 개체에만 특성을 부여해 과밀화를 막음
	if (!isEx && !isStage2 && !isStage1 && seed % 3 !== 0) {
		return null;
	}

	const elem = card.types[0] || 'Colorless';
	const koElem = ELEMENT_KO_LABEL[elem] ?? '무색';

	if (isStage1 || isStage2) {
		const roll = seed % 3;
		if (roll === 0) {
			return {
				name: '진화의 예지력',
				type: '진화 특성',
				text: '패에서 이 포켓몬으로 진화시켰을 때 1회 발동: 상대 뒷면 세트 카드 1장을 투시 공개하고 내 포켓몬 전원의 HP를 15 회복한다.'
			};
		}
		if (roll === 1) {
			return {
				name: `${koElem}의 지휘 오라`,
				type: '오라 특성',
				text: `이 포켓몬이 앞면으로 필드에 있는 한, 내 [${koElem}] 포켓몬의 기술 피해를 +10 증가시킨다.`
			};
		}
		return {
			name: '초전도 진화 공명',
			type: '진화 특성',
			text: '패에서 이 포켓몬으로 진화시켰을 때 1회 발동: 이 포켓몬에게 주력 기본 에너지 1개를 즉시 부착한다.'
		};
	}

	switch (archetype) {
		case 'bastion':
			return {
				name: '중갑 외피',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 상대 공격으로부터 받는 피해를 -10 줄인다.'
			};
		case 'trickster':
			return {
				name: elem === 'Fire' ? '잔불의 저주' : elem === 'Grass' || elem === 'Darkness' ? '맹독 포자' : '역습의 잔영',
				type: '유언 특성',
				text:
					elem === 'Fire'
						? '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 화상 상태로 만든다.'
						: elem === 'Grass' || elem === 'Darkness'
							? '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 독 상태로 만든다.'
							: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬에게 20 피해를 준다.'
			};
		case 'engine':
			return {
				name: '유언의 인도',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 내 덱에서 카드를 1장 뽑는다.'
			};
		case 'striker':
			return {
				name: '질풍 스텝',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 내 포켓몬의 후퇴 비용이 -1 줄어들고 1에너지 기술 피해를 +5 증가시킨다. (동명 특성 중복 불가)'
			};
		case 'executioner':
		default:
			return isEx
				? {
						name: `${koElem}의 패왕색`,
						type: '오라 특성',
						text: `이 포켓몬이 앞면으로 필드에 있는 한, 내 [${koElem}] 포켓몬의 기술 피해를 +10 증가시킨다. (동명 특성 중복 불가)`
					}
				: {
						name: '반격의 송곳니',
						type: '유언 특성',
						text: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬에게 15 피해를 준다.'
					};
	}
}

/**
 * 원작 포켓몬 상성과 TCG 10속성을 결합해 단일 약점 또는 다중 약점(2개 약점 케이스 포함)을 도출합니다.
 * - 물(Water): 풀(Grass) + 번개(Lightning) 2중 약점 (얼음 계열은 강철 + 격투/번개)
 * - 불꽃(Fire): 물(Water) + 격투(Fighting) 또는 비행불꽃은 물(Water) + 번개(Lightning)
 * - 풀(Grass): 불꽃(Fire) + 악/독(Darkness) 또는 비행풀은 불꽃(Fire) + 번개(Lightning)
 * - 격투(Fighting): 땅/바위 계열은 풀(Grass) + 물(Water), 순수 격투는 초(Psychic) 단일
 * - 강철(Metal): 불꽃(Fire) + 격투(Fighting)
 * - 악(Darkness): 독 계열은 격투(Fighting) + 초(Psychic), 악 계열은 풀(Grass) + 격투(Fighting)
 * - 무색(Colorless): 비행 계열은 번개(Lightning) + 물(Water), 순수 노말은 격투(Fighting) 단일
 * - 번개(Lightning): 순수 전기는 격투(Fighting) 단일, 비행전기는 번개 + 격투
 * - 초(Psychic): 고스트/독은 악 + 격투, 에스퍼/페어리는 악 또는 강철 단일
 * - 드래곤(Dragon): 공식 약점 유지 또는 무약점
 */
export function resolveNaturalWeaknesses(
	primaryType?: string,
	existing?: Array<{ type: string; value?: string }> | string | string[],
	cardName?: string
): { type: string; value: string }[] {
	const rawTypes: string[] = [];
	if (typeof existing === 'string') {
		if (existing.trim()) rawTypes.push(existing.trim());
	} else if (Array.isArray(existing)) {
		for (const item of existing) {
			const t = typeof item === 'string' ? item.trim() : item?.type?.trim();
			if (t && !rawTypes.includes(t)) rawTypes.push(t);
		}
	}

	// 이미 2개 이상의 다중 약점이 명시된 경우 그대로 보존
	if (rawTypes.length >= 2) {
		return rawTypes.map((type) => ({ type, value: '+20' }));
	}

	const hint = rawTypes[0];
	const name = cardName ?? '';
	let resolved: string[];

	switch (primaryType) {
		case 'Water':
			if (hint === 'Metal') {
				resolved = /프리져/.test(name) ? ['Metal', 'Lightning'] : ['Metal', 'Fighting'];
			} else {
				resolved = ['Grass', 'Lightning'];
			}
			break;
		case 'Fire':
			if (hint === 'Lightning' || /리자몽|파이어|태우지네|다태우지네/.test(name)) {
				resolved = ['Water', 'Lightning'];
			} else {
				resolved = ['Water', 'Fighting'];
			}
			break;
		case 'Grass':
			resolved =
				hint === 'Lightning' ||
				/캐터피|단데기|버터플|뿔충이|딱충이|독침붕|파라스|파라섹트|콘팡|도나리|스라크|쁘사이저/.test(
					name
				)
					? ['Fire', 'Lightning']
					: ['Fire', 'Darkness'];
			break;
		case 'Lightning':
			if (hint === 'Lightning' || /썬더/.test(name)) {
				resolved = ['Lightning', 'Fighting'];
			} else if (/코일/.test(name)) {
				resolved = ['Fighting', 'Fire'];
			} else {
				resolved = ['Fighting'];
			}
			break;
		case 'Fighting':
			if (hint === 'Grass' || hint === 'Water') {
				resolved = ['Grass', 'Water'];
			} else {
				resolved = ['Psychic'];
			}
			break;
		case 'Psychic':
			if (/고오스|고우스트|팬텀/.test(name)) {
				resolved = ['Darkness', 'Fighting'];
			} else if (hint === 'Metal') {
				resolved = ['Metal'];
			} else {
				resolved = [hint || 'Darkness'];
			}
			break;
		case 'Darkness':
			resolved = hint === 'Fighting' ? ['Fighting', 'Psychic'] : ['Grass', 'Fighting'];
			break;
		case 'Metal':
			resolved = ['Fire', 'Fighting'];
			break;
		case 'Colorless':
			resolved = hint === 'Lightning' ? ['Lightning', 'Water'] : ['Fighting'];
			break;
		case 'Dragon':
			resolved = rawTypes;
			break;
		default:
			resolved = rawTypes.length > 0 ? rawTypes : [];
			break;
	}

	const unique = Array.from(new Set(resolved.filter(Boolean)));
	return unique.map((type) => ({ type, value: '+20' }));
}
