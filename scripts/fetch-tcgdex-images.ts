/**
 * 게임에 들어 있는 확장팩(src/lib/data/sets/*.json)의 카드 그림을 TCGdex 공개 주소에서 받는다.
 *   npx tsx scripts/fetch-tcgdex-images.ts [출력 폴더, 기본 static/card-images/tcgdex]
 * 이미 받은 그림은 건너뛰므로 중간에 멈춰도 다시 실행하면 이어받는다.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const OUT = process.argv[2] ?? 'static/card-images/tcgdex';
const SETS = 'src/lib/data/sets';
const jobs = readdirSync(SETS)
	.filter((f) => f.endsWith('.json'))
	.flatMap((f) => {
		const cards: { num: string }[] = JSON.parse(readFileSync(join(SETS, f), 'utf8'));
		return cards.map((c) => `ko/tcgp/${f.replace('.json', '')}/${c.num}/high.webp`);
	});
const queue = jobs.filter((path) => !existsSync(join(OUT, path)));
const wanted = queue.length;
const failed: string[] = [];
console.log(`전체 ${jobs.length}장, 받을 그림 ${wanted}장`);

async function download(path: string) {
	const res = await fetch(`https://assets.tcgdex.net/${path}`, { signal: AbortSignal.timeout(20_000) });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const body = Buffer.from(await res.arrayBuffer());
	if (body.toString('latin1', 0, 4) !== 'RIFF' || body.toString('latin1', 8, 12) !== 'WEBP') {
		throw new Error('WebP 그림이 아님');
	}
	const file = join(OUT, path);
	await mkdir(dirname(file), { recursive: true });
	await writeFile(`${file}.part`, body);
	await rename(`${file}.part`, file);
}

// 서버 부담을 줄이려고 한 번에 3장씩, 쉬어 가며 받는다
await Promise.all(
	Array.from({ length: 3 }, async () => {
		for (let path = queue.shift(); path; path = queue.shift()) {
			await download(path).catch((e: Error) => failed.push(`${path} ${e.message}`));
			await new Promise((r) => setTimeout(r, 150));
		}
	})
);
console.log(`새로 받음 ${wanted - failed.length}장, 실패 ${failed.length}장`);
if (failed.length) {
	console.log(failed.slice(0, 20).join('\n'));
	process.exit(1);
}
