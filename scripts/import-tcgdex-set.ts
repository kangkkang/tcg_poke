/**
 * TCGdex 공개 카드 데이터(MIT)에서 한 확장팩의 한국어 정보만 뽑아 JSON으로 만든다.
 *   git clone https://github.com/tcgdex/cards-database
 *   npx tsx scripts/import-tcgdex-set.ts "<cards-database>/data/Pokémon TCG Pocket/Genetic Apex" src/lib/data/sets/A1.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { transformSync } from 'esbuild';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
	console.error('사용법: npx tsx scripts/import-tcgdex-set.ts <세트 폴더> <출력 JSON>');
	process.exit(2);
}

function load(file: string, from = dir): any {
	// 카드 파일은 객체 하나만 내보내므로 import 줄을 지우고 값만 읽는다
	const source = readFileSync(join(from, file), 'utf8')
		.replace(/^import .*$/gm, '')
		.replace(/^\s*set: Set,$/m, '')
		.replace(/export default card;?/, 'return card;');
	const { code } = transformSync(`function load() {${source}}`, { loader: 'ts' });
	return new Function(`${code}; return load();`)();
}

const files = readdirSync(dir).filter((f) => /^\d+\.ts$/.test(f)).sort();
const raw = files.map((f) => ({ num: f.slice(0, 3), card: load(f) }));
const koByEn = new Map<string, string>(raw.map(({ card }) => [card.name.en, card.name.ko]));
/** 진화 전 포켓몬이 다른 확장팩에만 있을 때 거기서 한국어 이름을 찾는다 */
function koreanNameOf(en: string): string | undefined {
	if (koByEn.has(en)) return koByEn.get(en);
	for (const sibling of readdirSync(dirname(dir), { withFileTypes: true })) {
		if (!sibling.isDirectory()) continue;
		const from = join(dirname(dir), sibling.name);
		for (const file of readdirSync(from).filter((f) => /^\d+\.ts$/.test(f))) {
			if (!readFileSync(join(from, file), 'utf8').includes(`en: "${en}"`)) continue;
			const { name } = load(file, from);
			if (name.en === en && name.ko) {
				koByEn.set(en, name.ko);
				return name.ko;
			}
		}
	}
	return undefined;
}

const RARITY: Record<string, string> = {
	'One Diamond': '♦1', 'Two Diamond': '♦2', 'Three Diamond': '♦3', 'Four Diamond': '♦4',
	'One Star': '★1', 'Two Star': '★2', 'Three Star': '★3', Crown: '왕관',
	'One Shiny': '색이 다른1', 'Two Shiny': '색이 다른2'
};
// 원본 데이터에 등급이 비어 있어 카드 그림에서 확인한 값
const RARITY_FIXES: Record<string, string> =
	basename(out) === 'A1.json' ? { '265': '★2', '279': '★2' } : {};
const STAGE: Record<string, string> = { Basic: '기본', Stage1: '1진화', Stage2: '2진화' };
const TRAINER: Record<string, string> = { Item: '아이템', Supporter: '서포트', Tool: '포켓몬의 도구' };
const TYPE: Record<string, string> = {
	R: '불꽃', W: '물', G: '풀', L: '번개', P: '초', F: '격투', D: '악', M: '강철', C: '무색', N: '드래곤'
};
const problems: string[] = [];
const need = <T>(value: T | undefined, what: string): T => {
	if (value === undefined || value === null || value === '') problems.push(what);
	return value as T;
};
/** 원본 글에 섞여 있는 게임 내부 코드 조각을 사람이 읽는 글로 바꾼다 */
const tidy = (t: string) =>
	t
		.replace(/\[Text:AdditionalName v="ADDITIONAL_NAME_Alora"[^\]]*\](\[Text:Char [^\]]*\])?/g, '알로라')
		// 줄바꿈 방지 구간 앞에는 태그 값이 한 번 더 적혀 있다: "50× 50데미지를[/Ctrl:NoBreak]"
		.replace(/(?:\{[A-Z]\}|\d+|[A-Za-z]+)([×+-]\s?\d+[^[\]\s]*)\[\/Ctrl:NoBreak\]/g, '$1')
		.replace(/\{ex\}/g, 'ex')
		.replace(/eul_reul/g, '을')
		.replace(/i_(?=라면)/g, '이')
		.replace(/Basic Pokémon(?=기본)/g, '');
const text = (value: any) => {
	const ko = value?.ko && tidy(value.ko)
		.replace(/\{([A-Z])\}/g, (_: string, k: string) => `[${need(TYPE[k], `기호 ${k}`)}]`)
		.replace(/\s*\n\s*/g, ' ');
	if (ko && /\[\/?[A-Za-z]|\{|_|v="/.test(ko)) problems.push(`코드 조각이 남음: ${ko}`);
	return ko;
};

const cards = raw.map(({ num, card }) => {
	const evolveEn = card.evolveFrom?.en;
	return {
		num,
		name: need(card.name.ko, `${num} 이름`),
		englishName: card.name.en,
		artist: card.illustrator,
		rarity: need(RARITY[card.rarity] ?? RARITY_FIXES[num], `${num} 등급 ${card.rarity}`),
		boosters: card.boosters,
		...(card.category === 'Pokemon'
			? {
					hp: need(card.hp, `${num} HP`),
					types: need(card.types, `${num} 속성`),
					stage: need(STAGE[card.stage], `${num} 단계 ${card.stage}`),
					evolvesFrom: evolveEn ? need(koreanNameOf(evolveEn), `${num} 진화 전 ${evolveEn}`) : undefined,
					ex: card.suffix === 'EX' ? true : undefined,
					abilities: card.abilities?.map((a: any) => ({
						name: need(a.name.ko, `${num} 특성`),
						text: need(text(a.effect), `${num} 특성 설명`)
					})),
					attacks: card.attacks?.map((a: any) => ({
						name: need(a.name.ko, `${num} 기술`),
						cost: a.cost ?? [],
						damage: a.damage === undefined ? '' : String(a.damage),
						text: a.effect ? need(text(a.effect), `${num} 기술 설명`) : undefined
					})),
					weakness: card.weaknesses?.[0]?.type,
					retreat: card.retreat ?? 0,
					flavor: text(card.description)
				}
			: {
					trainer: need(TRAINER[card.trainerType], `${num} 트레이너스 ${card.trainerType}`),
					effect: need(text(card.effect), `${num} 효과`)
				})
	};
});

writeFileSync(out, `[\n${cards.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`${cards.length}장 저장, 빠진 값 ${problems.length}개`);
if (problems.length) console.log(problems.join('\n'));
