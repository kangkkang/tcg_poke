/**
 * 카드 이미지를 한 번 내려받아 이미지 저장소 폴더에 넣는다.
 * GitHub Actions의 card-images 브랜치 워크플로가 실행한다. 로컬에서도 실행 가능:
 *   npx tsx scripts/mirror-card-images.ts --out ../card-images [--sets B1a,A1] [--commit]
 *
 * - 사이트 부담을 줄이려고 동시에 3개까지, 요청 사이에 쉬면서 받는다
 * - 이미 받은 파일은 건너뛰므로 중간에 멈춰도 다시 실행하면 이어서 받는다
 * - 저장 경로는 src/lib/domain/card-image.ts 규칙과 같다
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getBasicEnergyPool } from '#lib/domain/pack-engine';
import { getStarterDeckPackages } from '#lib/domain/leveling-system';
import {
	TACTICAL_FIELD_CARDS,
	TACTICAL_FLIP_MONSTERS,
	TACTICAL_TRAP_CARDS
} from '#lib/domain/tactical-catalog';
import type { TcgCard } from '#lib/domain/types';
import { getKoreanPocketSetCards, getKoreanPocketSets } from '#lib/server/tcgp-ko-provider';

const SOURCES = [
	{ origin: 'https://game.pokemontcgpocket.app/', folder: '' },
	{ origin: 'https://images.pokemontcg.io/', folder: 'global/' }
];
const CONCURRENCY = 3;
const PAUSE_MS = 250;
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 8 * 1024 * 1024;

export interface MirrorOptions {
	out: string;
	sets?: string[];
	commit?: boolean;
	pauseMs?: number;
	log?: (line: string) => void;
}

export interface MirrorResult {
	saved: number;
	skipped: number;
	failed: string[];
	sets: number;
}

/** 원래 주소를 저장소 안 경로로 바꾼다. 대상 사이트가 아니면 null */
export function storagePath(url: string): string | null {
	const source = SOURCES.find((s) => url.startsWith(s.origin));
	if (!source) return null;
	const rest = url.slice(source.origin.length).split(/[?#]/)[0];
	if (!rest || rest.split('/').some((part) => part === '..' || part === '')) return null;
	return source.folder + rest;
}

function cardUrls(cards: TcgCard[]): string[] {
	return cards.flatMap((c) => [c.images?.large, c.images?.small]).filter(Boolean) as string[];
}

/** 게임에 들어 있는 카드(스타터, 택티컬, 기본 에너지) 이미지 */
function builtInUrls(): string[] {
	const starters = getStarterDeckPackages().flatMap((p) => p.entries.map((e) => e.card));
	return cardUrls([
		...starters,
		...TACTICAL_FIELD_CARDS,
		...TACTICAL_FLIP_MONSTERS,
		...TACTICAL_TRAP_CARDS,
		...getBasicEnergyPool()
	] as TcgCard[]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function download(url: string, file: string): Promise<void> {
	let lastError: unknown;
	for (let attempt = 1; attempt <= 3; attempt += 1) {
		try {
			const res = await fetch(url, {
				signal: AbortSignal.timeout(TIMEOUT_MS),
				headers: { 'User-Agent': 'tcg-poke-image-mirror (one-time copy)' }
			});
			if (res.status === 404) throw new Error('404');
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const type = res.headers.get('content-type') ?? '';
			if (!type.startsWith('image/')) throw new Error(`이미지가 아님: ${type}`);
			const body = new Uint8Array(await res.arrayBuffer());
			if (body.length === 0 || body.length > MAX_BYTES) throw new Error(`크기 이상: ${body.length}`);
			await mkdir(dirname(file), { recursive: true });
			await writeFile(`${file}.part`, body);
			await rename(`${file}.part`, file);
			return;
		} catch (err) {
			lastError = err;
			if (err instanceof Error && err.message === '404') break;
			await sleep(1000 * attempt * attempt);
		}
	}
	throw lastError;
}

async function mirrorUrls(
	urls: string[],
	out: string,
	pauseMs: number,
	result: MirrorResult
): Promise<number> {
	const queue = [...new Set(urls)]
		.map((url) => ({ url, path: storagePath(url) }))
		.filter((x): x is { url: string; path: string } => x.path !== null)
		.filter((x) => {
			if (!existsSync(join(out, x.path))) return true;
			result.skipped += 1;
			return false;
		});
	let saved = 0;
	const worker = async () => {
		for (let job = queue.shift(); job; job = queue.shift()) {
			try {
				await download(job.url, join(out, job.path));
				saved += 1;
			} catch (err) {
				result.failed.push(`${job.url} ${err instanceof Error ? err.message : err}`);
			}
			await sleep(pauseMs);
		}
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	result.saved += saved;
	return saved;
}

function commitAndPush(out: string, message: string): void {
	const git = (...args: string[]) => execFileSync('git', args, { cwd: out, stdio: 'inherit' });
	git('add', '-A', '--', '.');
	try {
		execFileSync('git', ['diff', '--cached', '--quiet'], { cwd: out });
		return; // 바뀐 파일 없음
	} catch {
		git('commit', '-q', '-m', message);
		git('push', '-q');
	}
}

export async function mirrorCardImages(options: MirrorOptions): Promise<MirrorResult> {
	const out = resolve(options.out);
	const log = options.log ?? console.log;
	const pauseMs = options.pauseMs ?? PAUSE_MS;
	const result: MirrorResult = { saved: 0, skipped: 0, failed: [], sets: 0 };

	const builtIn = await mirrorUrls(builtInUrls(), out, pauseMs, result);
	log(`게임 기본 카드: ${builtIn}장 저장`);
	if (options.commit) commitAndPush(out, '게임 기본 카드 이미지');

	const wanted = options.sets?.length ? new Set(options.sets) : null;
	const sets = (await getKoreanPocketSets()).filter((s) => !wanted || wanted.has(s.id));
	for (const set of sets) {
		const cards = await getKoreanPocketSetCards(set.id);
		const saved = await mirrorUrls(cardUrls(cards), out, pauseMs, result);
		result.sets += 1;
		log(`[${result.sets}/${sets.length}] ${set.id} ${set.name}: 카드 ${cards.length}장, 새 파일 ${saved}개`);
		if (options.commit) commitAndPush(out, `${set.id} ${set.name} 카드 이미지`);
	}

	log(`완료: 새 파일 ${result.saved}개, 이미 있음 ${result.skipped}개, 실패 ${result.failed.length}개`);
	const failedFile = join(out, 'failed.txt');
	if (result.failed.length) {
		await writeFile(failedFile, `${result.failed.join('\n')}\n`);
		log(result.failed.slice(0, 20).join('\n'));
	} else {
		await rm(failedFile, { force: true });
	}
	return result;
}

function readArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	const out = readArg('out');
	if (!out) {
		console.error('사용법: npx tsx scripts/mirror-card-images.ts --out <폴더> [--sets B1a,A1] [--commit]');
		process.exit(2);
	}
	const sets = readArg('sets')?.split(',').map((s) => s.trim()).filter((s) => s && s !== 'all');
	mirrorCardImages({ out, sets, commit: process.argv.includes('--commit') })
		.then((r) => {
			// 일부 실패는 다시 실행하면 이어 받으므로 작업 전체를 실패로 보지 않음. 전부 실패하면 실패
			if (r.saved === 0 && r.failed.length > 0) process.exit(1);
		})
		.catch((err) => {
			console.error(err);
			process.exit(1);
		});
}
