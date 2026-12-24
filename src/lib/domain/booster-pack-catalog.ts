import type { BoosterPackVariant, TcgCard, TcgSet } from './types';

const PACK_CDN_BASE = 'https://pokemontcgpocket.app';

const LUXURY_CARD_BACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#111726"/>
    <stop offset="50%" stop-color="#0b0f1a"/>
    <stop offset="100%" stop-color="#070a12"/>
  </linearGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="62%">
    <stop offset="0%" stop-color="#1c263b" stop-opacity="0.48"/>
    <stop offset="100%" stop-color="#070a12" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#ebd59b"/>
    <stop offset="38%" stop-color="#c49f59"/>
    <stop offset="72%" stop-color="#8b6b32"/>
    <stop offset="100%" stop-color="#dfc17d"/>
  </linearGradient>
  <pattern id="mesh" width="20" height="20" patternUnits="userSpaceOnUse">
    <path d="M10 0L20 10L10 20L0 10Z" fill="none" stroke="#d4b26a" stroke-width="0.35" stroke-opacity="0.055"/>
  </pattern>
</defs>
<rect width="250" height="350" rx="14" fill="url(#bg)"/>
<rect width="250" height="350" rx="14" fill="url(#vignette)"/>
<rect x="18" y="18" width="214" height="314" rx="7" fill="url(#mesh)"/>
<rect x="12.5" y="12.5" width="225" height="325" rx="10" fill="none" stroke="url(#gold)" stroke-width="1.1" stroke-opacity="0.68"/>
<rect x="18.5" y="18.5" width="213" height="313" rx="7" fill="none" stroke="url(#gold)" stroke-width="0.5" stroke-opacity="0.3"/>
<g fill="url(#gold)" fill-opacity="0.52">
  <polygon points="26,23 28.5,25.5 26,28 23.5,25.5"/>
  <polygon points="224,23 226.5,25.5 224,28 221.5,25.5"/>
  <polygon points="26,322 28.5,324.5 26,327 23.5,324.5"/>
  <polygon points="224,322 226.5,324.5 224,327 221.5,324.5"/>
</g>
<g transform="translate(125 175)">
  <circle r="43" fill="none" stroke="url(#gold)" stroke-width="0.6" stroke-opacity="0.3"/>
  <path d="M0 -60 L2.2 -43 L0 -39 L-2.2 -43 Z" fill="url(#gold)" fill-opacity="0.48"/>
  <path d="M0 60 L2.2 43 L0 39 L-2.2 43 Z" fill="url(#gold)" fill-opacity="0.48"/>
  <circle r="31" fill="#090d16" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.86"/>
  <path d="M-23.5 -6.5 A24.5 24.5 0 0 1 23.5 -6.5" fill="none" stroke="url(#gold)" stroke-width="0.65" stroke-opacity="0.32"/>
  <line x1="-31" y1="0" x2="-11.5" y2="0" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.85"/>
  <line x1="11.5" y1="0" x2="31" y2="0" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.85"/>
  <circle r="11.5" fill="#0b101b" stroke="url(#gold)" stroke-width="1.5" stroke-opacity="0.9"/>
  <circle r="4" fill="url(#gold)" fill-opacity="0.82"/>
</g>
</svg>`;

export const OFFICIAL_CARD_BACK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(LUXURY_CARD_BACK_SVG)}`;

interface RawBoosterSpec {
	id: string;
	name: string;
	subLabel?: string;
	path: string;
}

/**
 * pokemontcgpocket.app/ko 공식 부스터 팩 파우치 아트워크 전체 매핑 (27개 한국 확장팩 · 33개 부스터 파우치)
 */
const KO_SET_BOOSTER_MAP: Record<string, RawBoosterSpec[]> = {
	C1: [
		{
			id: 'boo_C1-mega-mewtwo-x',
			name: '듀얼 퓨전 메가뮤츠X',
			subLabel: '메가뮤츠X 팩',
			path: '/images/pack/dual-fusion-mega-mewtwo-x-pack.webp'
		},
		{
			id: 'boo_C1-pikachu',
			name: '듀얼 퓨전 피카츄',
			subLabel: '피카츄 팩',
			path: '/images/pack/dual-fusion-pikachu-pack.webp'
		}
	],
	SP1: [
		{
			id: 'SP1',
			name: '스페셜 팩 첫 파트너',
			path: '/images/pack/special-pack-first-partners-pack.webp'
		}
	],
	B4b: [
		{
			id: 'B4b',
			name: '하이클래스팩 MEGA',
			path: '/images/pack/deluxe-pack-mega-pack.webp'
		}
	],
	B4a: [
		{
			id: 'B4a',
			name: '로켓단의 야망',
			path: '/images/pack/team-rockets-ambition-pack.webp'
		}
	],
	B4: [
		{
			id: 'B4',
			name: '천공의 지배자',
			path: '/images/pack/ruler-of-the-skies-pack.webp'
		}
	],
	B3b: [
		{
			id: 'B3b',
			name: '미라클 데이즈',
			path: '/images/pack/everyday-wonders-pack.webp'
		}
	],
	B3a: [
		{
			id: 'B3a',
			name: '진격 패러독스',
			path: '/images/pack/paradox-drive-pack.webp'
		}
	],
	B3: [
		{
			id: 'B3',
			name: '파동 비트',
			path: '/images/pack/pulsing-aura-pack.webp'
		}
	],
	B2b: [
		{
			id: 'B2b',
			name: '샤이닝 메가',
			path: '/images/pack/mega-shine-pack.webp'
		}
	],
	B2a: [
		{
			id: 'B2a',
			name: '팔데아 원더',
			path: '/images/pack/paldean-wonders-pack.webp'
		}
	],
	B2: [
		{
			id: 'B2',
			name: '몽환 퍼레이드',
			path: '/images/pack/fantastical-parade-pack.webp'
		}
	],
	B1a: [
		{
			id: 'B1a',
			name: '홍련 블레이즈',
			path: '/images/pack/crimson-blaze-pack.jpg'
		}
	],
	B1: [
		{
			id: 'B1',
			name: '메가라이징',
			path: '/images/pack/mega-rising-pack.webp'
		}
	],
	A4b: [
		{
			id: 'A4b',
			name: '하이클래스팩 ex',
			path: '/images/pack/deluxe-pack-ex.webp'
		}
	],
	A4a: [
		{
			id: 'A4a',
			name: '미지의 수역',
			path: '/images/pack/secluded-springs-pack.webp'
		}
	],
	A4: [
		{
			id: 'boo_A4-lugia',
			name: '하늘과 바다의 인도 루기아',
			subLabel: '루기아 팩',
			path: '/images/pack/lugia-pack.webp'
		},
		{
			id: 'boo_A4-ho-oh',
			name: '하늘과 바다의 인도 칠색조',
			subLabel: '칠색조 팩',
			path: '/images/pack/ho-oh-pack.webp'
		}
	],
	A3b: [
		{
			id: 'A3b',
			name: '이브이 가든',
			path: '/images/pack/eevee-grove-pack.webp'
		}
	],
	A3a: [
		{
			id: 'A3a',
			name: '이차원 크라이시스',
			path: '/images/pack/extradimensional-crisis-pack.webp'
		}
	],
	A3: [
		{
			id: 'boo_A3-lunala',
			name: '쌍천의 수호자 루나아라',
			subLabel: '루나아라 팩',
			path: '/images/pack/lunala-pack.webp'
		},
		{
			id: 'boo_A3-solgaleo',
			name: '쌍천의 수호자 솔가레오',
			subLabel: '솔가레오 팩',
			path: '/images/pack/solgaleo-pack.webp'
		}
	],
	A2b: [
		{
			id: 'A2b',
			name: '샤이닝 하이',
			path: '/images/pack/shining-revelry-pack.webp'
		}
	],
	A2a: [
		{
			id: 'A2a',
			name: '초극의 빛',
			path: '/images/pack/triumphant-light-pack.webp'
		}
	],
	A2: [
		{
			id: 'boo_A2-dialga',
			name: '시공의 격투 디아루가',
			subLabel: '디아루가 팩',
			path: '/images/pack/dialga-pack.webp'
		},
		{
			id: 'boo_A2-palkia',
			name: '시공의 격투 펄기아',
			subLabel: '펄기아 팩',
			path: '/images/pack/palkia-pack.webp'
		}
	],
	A1a: [
		{
			id: 'A1a',
			name: '환상이 있는 섬',
			path: '/images/pack/mythical-island-pack.webp'
		}
	],
	A1: [
		{
			id: 'boo_A1-charizard',
			name: '최강의 유전자 리자몽',
			subLabel: '리자몽 팩',
			path: '/images/pack/charizard-pack.webp'
		},
		{
			id: 'boo_A1-mewtwo',
			name: '최강의 유전자 뮤츠',
			subLabel: '뮤츠 팩',
			path: '/images/pack/mewtwo-pack.webp'
		},
		{
			id: 'boo_A1-pikachu',
			name: '최강의 유전자 피카츄',
			subLabel: '피카츄 팩',
			path: '/images/pack/pikachu-pack.webp'
		}
	],
	'P-C': [
		{
			id: 'P-C',
			name: 'PROMO-C 스페셜 팩',
			path: '/images/pack/promos-c-pack-v2.webp'
		}
	],
	'P-B': [
		{
			id: 'P-B',
			name: 'PROMO-B 스페셜 팩',
			path: '/images/pack/promos-b-pack.webp'
		}
	],
	'P-A': [
		{
			id: 'P-A',
			name: 'PROMO-A 스페셜 팩',
			path: '/images/pack/promos-a-pack.webp'
		}
	]
};

export function getBoostersForSet(setId: string, fallbackSetName?: string): BoosterPackVariant[] {
	const specs = KO_SET_BOOSTER_MAP[setId];
	if (specs && specs.length > 0) {
		return specs.map((spec) => ({
			id: spec.id,
			setId,
			name: spec.name,
			subLabel: spec.subLabel,
			packImage: `${PACK_CDN_BASE}${spec.path}`
		}));
	}
	return [
		{
			id: setId,
			setId,
			name: fallbackSetName ?? setId,
			packImage: `${PACK_CDN_BASE}/images/pack/crimson-blaze-pack.jpg`
		}
	];
}

export function getPrimaryPackImage(setId: string, fallbackSetName?: string): string {
	return getBoostersForSet(setId, fallbackSetName)[0].packImage;
}

/** 지금 열 수 있는 확장팩. 나머지는 "추후 공개"로 보이고 뜯기와 제작이 막힌다 */
const OPEN_SET_IDS = new Set(['A1']);

export function isSetLocked(setId: string): boolean {
	return !OPEN_SET_IDS.has(setId);
}

/** 추후 공개 확장팩의 카드인지. 스타터·함정·프로모처럼 팩으로 팔지 않는 카드는 잠그지 않는다 */
export function isCardLocked(card: TcgCard): boolean {
	return card.setId in KO_SET_BOOSTER_MAP && !card.setId.startsWith('P-') && isSetLocked(card.setId);
}

/** 고른 부스터 팩에서 실제로 나오는 카드만 남긴다 */
export function filterCardsForBooster(cards: TcgCard[], boosterId: string): TcgCard[] {
	return cards.filter((c) => !c.boosterIds || c.boosterIds.includes(boosterId));
}

export interface EnrichedBoosterCarouselEntry {
	booster: BoosterPackVariant;
	set: TcgSet;
}

/**
 * 공식 사이트(#gacha) 순서처럼 최신 메인 부스터 팩을 우선 배치하고 프로모 세트는 뒤쪽에 정렬한 캐러셀 엔트리 생성
 */
export function buildBoosterCarouselEntries(sets: TcgSet[]): EnrichedBoosterCarouselEntry[] {
	const mainSets = sets.filter((s) => !s.id.startsWith('P-'));
	const promoSets = sets.filter((s) => s.id.startsWith('P-'));
	const orderedSets = [...mainSets, ...promoSets];

	const entries: EnrichedBoosterCarouselEntry[] = [];
	for (const set of orderedSets) {
		const boosters =
			set.boosters && set.boosters.length > 0 ? set.boosters : getBoostersForSet(set.id, set.name);
		for (const booster of boosters) {
			entries.push({ booster, set });
		}
	}
	return entries;
}

export interface PackTearGeometry {
	bodyClipPath: string;
	stripClipPath: string;
	cutXPercent: number;
	cutYPercent: number;
	seamPolyline: string;
}

function mulberry32(seed: number): () => number {
	let t = seed >>> 0;
	return () => {
		t += 0x6d2b79f5;
		let x = Math.imul(t ^ (t >>> 15), 1 | t);
		x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * 공식 사이트(PackOpeningExperience)의 상단 12% 지그재그 절취선 clip-path 수식 구현
 * tearY = 0.12, amplitude = 0.018, segments = 28
 */
export function computePackTearGeometry(seed: number, progress: number): PackTearGeometry {
	const tearY = 0.12;
	const amplitude = 0.018;
	const segments = 28;
	const clamped = Math.max(0, Math.min(1, progress));
	const rng = mulberry32(seed);

	const points: Array<[number, number]> = [];
	for (let i = 0; i <= segments; i++) {
		const x = i / segments;
		if (i === 0 || i === segments) {
			points.push([x, tearY]);
		} else {
			const dir = i % 2 === 0 ? 1 : -1;
			const jitter = (0.45 + 0.55 * rng()) * amplitude * dir;
			points.push([x, tearY + jitter]);
		}
	}

	const seamPolyline = points
		.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`)
		.join(' ');

	if (clamped <= 0.001) {
		return {
			bodyClipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
			stripClipPath: 'polygon(0% 0%, 0% 0%, 0% 0%)',
			cutXPercent: 0,
			cutYPercent: tearY * 100,
			seamPolyline
		};
	}

	const cutPoints: Array<[number, number]> = [];
	let cutY = tearY;
	for (let i = 0; i < points.length; i++) {
		const [px, py] = points[i];
		if (px <= clamped) {
			cutPoints.push([px, py]);
			cutY = py;
		} else {
			const [prevX, prevY] = points[Math.max(0, i - 1)];
			const span = px - prevX || 1;
			const ratio = (clamped - prevX) / span;
			cutY = prevY + (py - prevY) * ratio;
			cutPoints.push([clamped, cutY]);
			break;
		}
	}

	const toPct = ([x, y]: [number, number]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`;

	if (clamped >= 0.999) {
		const fullSeam = points.map(toPct).join(', ');
		const revSeam = [...points].reverse().map(toPct).join(', ');
		return {
			bodyClipPath: `polygon(${fullSeam}, 100% 100%, 0% 100%)`,
			stripClipPath: `polygon(0% 0%, 100% 0%, ${revSeam})`,
			cutXPercent: 100,
			cutYPercent: tearY * 100,
			seamPolyline
		};
	}

	const cutSeam = cutPoints.map(toPct).join(', ');
	const revCutSeam = [...cutPoints].reverse().map(toPct).join(', ');
	const cutXPct = (clamped * 100).toFixed(2);

	return {
		bodyClipPath: `polygon(${cutSeam}, ${cutXPct}% 0%, 100% 0%, 100% 100%, 0% 100%)`,
		stripClipPath: `polygon(0% 0%, ${cutXPct}% 0%, ${revCutSeam})`,
		cutXPercent: clamped * 100,
		cutYPercent: cutY * 100,
		seamPolyline
	};
}

export type PackRevealTier = 'matte' | 'foil' | 'holo' | 'shiny' | 'crown';

export interface PackRevealTierVisual {
	tier: PackRevealTier;
	label: string;
	rimShadow: string;
	rayColor: string;
	particleColors: string[];
	screenFlash: 'none' | 'white' | 'gold';
}

export function getPackRevealVisual(card: TcgCard): PackRevealTierVisual {
	const rarityText = `${card.rarity} ${card.holo.dataRarity}`.toLowerCase();
	const holoTier = card.holo.tier;

	if (rarityText.includes('crown') || rarityText.includes('♛') || holoTier >= 6) {
		return {
			tier: 'crown',
			label: '♛ CROWN / SECRET',
			rimShadow:
				'0 0 0 2px rgba(251, 191, 36, 0.95), 0 0 34px 8px rgba(251, 191, 36, 0.62), 0 0 68px 18px rgba(244, 114, 182, 0.35)',
			rayColor: 'rgba(253, 224, 71, 0.55)',
			particleColors: ['#fde047', '#f59e0b', '#f472b6', '#ffffff'],
			screenFlash: 'gold'
		};
	}

	if (
		rarityText.includes('shiny') ||
		rarityText.includes('✵') ||
		rarityText.includes('★★★') ||
		holoTier === 5
	) {
		return {
			tier: 'shiny',
			label: '✦ IMMERSIVE / ULTRA',
			rimShadow:
				'0 0 0 2px rgba(232, 121, 249, 0.88), 0 0 28px 6px rgba(56, 189, 248, 0.5), 0 0 54px 12px rgba(232, 121, 249, 0.35)',
			rayColor: 'rgba(232, 121, 249, 0.45)',
			particleColors: ['#e879f9', '#38bdf8', '#fde047', '#ffffff'],
			screenFlash: 'white'
		};
	}

	if (holoTier === 4 || rarityText.includes('★')) {
		return {
			tier: 'holo',
			label: '★ ART / DOUBLE RARE',
			rimShadow:
				'0 0 0 1.5px rgba(103, 232, 249, 0.85), 0 0 24px 5px rgba(56, 189, 248, 0.45), 0 0 42px 10px rgba(250, 204, 21, 0.25)',
			rayColor: 'rgba(56, 189, 248, 0.38)',
			particleColors: ['#67e8f9', '#facc15', '#c084fc'],
			screenFlash: 'white'
		};
	}

	if (holoTier === 3 || rarityText.includes('♦3') || rarityText.includes('♦4')) {
		return {
			tier: 'foil',
			label: '◆ HOLO FOIL',
			rimShadow:
				'0 0 0 1.5px rgba(226, 232, 240, 0.72), 0 0 18px 3px rgba(148, 163, 184, 0.38)',
			rayColor: 'rgba(226, 232, 240, 0.28)',
			particleColors: ['#e2e8f0', '#93c5fd', '#fde68a'],
			screenFlash: 'none'
		};
	}

	return {
		tier: 'matte',
		label: 'STANDARD',
		rimShadow: '0 0 0 1px rgba(148, 163, 184, 0.28), 0 18px 36px rgba(0, 0, 0, 0.65)',
		rayColor: 'transparent',
		particleColors: [],
		screenFlash: 'none'
	};
}
