<script lang="ts" module>
	export type HomeCardId = 'deck' | 'binder' | 'expansion';
	const COLORS: Record<HomeCardId, [string, string]> = {
		deck: ['#f0762b', '#ffd9a8'],
		binder: ['#14808c', '#bfeae4'],
		expansion: ['#6a4bbf', '#dccfff']
	};
	const POCKETS: [number, number, string][] = [
		[24, 64, '#f0762b'],
		[37, 65, '#ffc04d'],
		[24, 86, '#8d6ad0'],
		[37, 87, '#2f9d63'],
		[58, 65, '#d9483b'],
		[71, 64, '#24a3d0'],
		[58, 87, '#ffc04d']
	];
</script>

<script lang="ts">
	let { id }: { id: HomeCardId } = $props();
	const [dark, light] = $derived(COLORS[id]);
</script>

<svg viewBox="0 0 104 148" aria-hidden="true">
	<rect width="104" height="148" fill={dark} />
	<path d="M0 40Q52 26 104 40V148H0z" fill={light} />
	{#if id === 'deck'}
		<g stroke="#fff" stroke-width="3">
			<rect x="24" y="58" width="42" height="60" rx="6" fill="#d9483b" transform="rotate(-14 45 88)" />
			<rect x="31" y="54" width="42" height="60" rx="6" fill="#ffc04d" />
			<rect x="38" y="56" width="42" height="60" rx="6" fill="#14808c" transform="rotate(14 59 86)" />
		</g>
		<path d="M60 70l9 14-9 14-9-14z" fill="#fff" transform="rotate(14 59 86)" />
	{:else if id === 'binder'}
		<path d="M52 60c-9-7-22-8-34-5v58c12-3 25-2 34 5 9-7 22-8 34-5V55c-12-3-25-2-34 5z" fill="#fff" />
		<path d="M52 60v58" stroke="#0b525b" stroke-width="3" />
		{#each POCKETS as [x, y, fill] (`${x}-${y}`)}
			<rect {x} {y} width="10" height="15" rx="2" {fill} />
		{/each}
	{:else}
		<rect x="20" y="54" width="54" height="64" rx="8" fill="#fff" />
		<path d="M29 66h30M29 77h36M29 88h22" stroke="#b9a7ea" stroke-width="5" stroke-linecap="round" />
		<circle cx="66" cy="96" r="17" fill="#8fe3f0" stroke="#ffc04d" stroke-width="6" />
		<path d="M78 109l12 13" stroke="#ffc04d" stroke-width="8" stroke-linecap="round" />
		<path d="M58 92a9 9 0 018-7" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" />
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
