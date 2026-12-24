import adapterAuto from '@sveltejs/adapter-auto';
import adapterStatic from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// STATIC_BUILD=1 이면 GitHub Pages용 정적 사이트로 빌드한다 (.github/workflows/deploy-pages.yml).
// 정적 사이트에는 서버(/api)가 없으므로 게임은 내장 시연 카드로 동작한다.
const staticBuild = process.env.STATIC_BUILD === '1';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: staticBuild ? adapterStatic() : adapterAuto(),
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	]
});
