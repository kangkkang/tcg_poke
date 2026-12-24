import { spawn } from 'node:child_process';

/**
 * 외부 페이지에 들어 있는 데이터 스크립트를 서버와 분리해서 해석한다.
 *
 * - 환경 변수가 없는 별도 Node 프로세스에서 실행 (서버 비밀값에 접근 불가)
 * - Node 권한 모델로 파일, 하위 프로세스, 워커를 차단
 * - 문자열 코드 생성 차단 + 호스트 객체를 넘기지 않아 vm 바깥으로 나갈 통로를 줄임
 * - 결과는 JSON 문자열로만 받음. 시간, 메모리, 출력 크기 제한
 *
 * 자식 프로세스를 만들 수 있는 Node 서버가 필요하다 (Edge 런타임 불가).
 */
const TIMEOUT_MS = 6000;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;
const MAX_PARALLEL = 3;

const CHILD_SOURCE = String.raw`
const vm = require('node:vm');
const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
	const code = Buffer.concat(chunks).toString('utf8');
	const ctx = vm.createContext(Object.create(null), {
		codeGeneration: { strings: false, wasm: false }
	});
	const prelude = 'var self = globalThis, window = globalThis, document = { currentScript: { remove() {} } };';
	const extract = '(() => {' +
		'const t = globalThis.$_TSR;' +
		'if (t && Array.isArray(t.buffer)) for (const fn of t.buffer) { if (typeof fn === "function") { try { fn(); } catch {} } }' +
		'const m = t && t.router && t.router.matches;' +
		'if (!Array.isArray(m)) return "null";' +
		'let data = {};' +
		'for (let i = m.length - 1; i >= 0; i--) if (m[i] && m[i].l && typeof m[i].l === "object") { data = m[i].l; break; }' +
		'const path = [];' +
		'return JSON.stringify(data, function (k, v) {' +
			'if (typeof v === "bigint") return Number(v);' +
			'if (!v || typeof v !== "object") return v;' +
			'while (path.length && path[path.length - 1] !== this) path.pop();' +
			'if (path.includes(v)) return undefined;' +
			'path.push(v);' +
			'return v;' +
		'});' +
	'})()';
	vm.runInContext(prelude, ctx);
	vm.runInContext(code, ctx, { timeout: 3000 });
	const out = vm.runInContext(extract, ctx, { timeout: 3000 });
	process.stdout.write(typeof out === 'string' ? out : 'null');
});
`;

let running = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
	if (running < MAX_PARALLEL) {
		running += 1;
		return;
	}
	// 자리는 release()가 넘겨주므로 여기서 running을 다시 올리지 않는다
	await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
	const next = waiting.shift();
	if (next) next();
	else running -= 1;
}

function runChild(code: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(
			process.execPath,
			[
				'--permission',
				'--disallow-code-generation-from-strings',
				'--max-old-space-size=192',
				'-e',
				CHILD_SOURCE
			],
			{ env: {}, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
		);
		const chunks: Uint8Array[] = [];
		let size = 0;
		let failure: Error | null = null;
		const stop = (message: string) => {
			failure ??= new Error(message);
			child.kill('SIGKILL');
		};
		const timer = setTimeout(() => stop('카드 데이터 해석 시간이 초과되었습니다.'), TIMEOUT_MS);

		child.stdout.on('data', (chunk: Uint8Array) => {
			size += chunk.length;
			if (size > MAX_OUTPUT_BYTES) stop('카드 데이터가 너무 큽니다.');
			else chunks.push(chunk);
		});
		child.stdin.on('error', () => {
			// 자식이 먼저 끝난 경우. 결과는 close에서 판정한다
		});
		child.on('error', (err) => {
			clearTimeout(timer);
			reject(err);
		});
		child.on('close', (exitCode) => {
			clearTimeout(timer);
			if (failure) reject(failure);
			else if (exitCode !== 0) reject(new Error('카드 데이터를 해석하지 못했습니다.'));
			else resolve(Buffer.concat(chunks).toString('utf8'));
		});
		child.stdin.end(code);
	});
}

/** 스크립트를 격리 실행하고 라우터의 마지막 loader 데이터를 돌려준다. 없으면 null */
export async function runIsolatedTsrScripts(
	scripts: string[]
): Promise<Record<string, any> | null> {
	const code = scripts.join(';\n');
	if (Buffer.byteLength(code) > MAX_INPUT_BYTES) throw new Error('카드 데이터가 너무 큽니다.');
	await acquire();
	try {
		const data: unknown = JSON.parse(await runChild(code));
		return data && typeof data === 'object' ? (data as Record<string, any>) : null;
	} finally {
		release();
	}
}
