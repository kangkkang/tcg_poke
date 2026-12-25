<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { isImageLoaded, markImageLoaded } from '#lib/services/image-cache';
	import { ensurePlayableBattleCard } from '#lib/domain/attack-effects';
	import { normalizeEnergyType } from '#lib/domain/ko-translator';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { CardAttack, TcgCard } from '#lib/domain/types';

	let {
		card,
		deferImage = false
	}: {
		card: TcgCard;
		/** true면 아직 그림을 부르지 않는다 (화면에서 먼 카드) */
		deferImage?: boolean;
	} = $props();

	const rawTac = $derived((card as Partial<TacticalCard>).tactical);
	const isFlipMonster = $derived(rawTac?.kind === 'flip-monster');

	const display = $derived.by(() => {
		if (isFlipMonster) return card;
		return ensurePlayableBattleCard(card);
	});

	const primaryType = $derived(normalizeEnergyType(display.types?.[0] || 'Colorless'));
	const typeKey = $derived(primaryType.toLowerCase());

	const isFullArt = $derived(
		Boolean(display.holo?.isGallery) || /^[★👑]|왕관|illustration|special art|rainbow|gold/i.test(display.rarity || '')
	);

	const isExCard = $derived(
		display.subtypes?.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase())) ||
			/\b(ex|VMAX|VSTAR|GX|V)$/i.test(display.name)
	);

	const stageLabel = $derived.by(() => {
		if (isFlipMonster) return '🔄 플립';
		const subs = display.subtypes ?? [];
		if (subs.some((s) => s.includes('2진화') || /stage\s*2/i.test(s))) return '2진화';
		if (subs.some((s) => s.includes('1진화') || /stage\s*1/i.test(s))) return '1진화';
		if (subs.some((s) => /vmax/i.test(s))) return 'VMAX';
		if (subs.some((s) => /vstar/i.test(s))) return 'VSTAR';
		if (subs.some((s) => /mega|메가/i.test(s))) return '메가';
		return '기본';
	});

	const parsedTitle = $derived.by(() => {
		const withoutFlip = display.name.replace(/\s*\[FLIP\]\s*/gi, '').trim();
		const suffixMatch = withoutFlip.match(/^(.*?)\s+(ex|VMAX|VSTAR|GX|V)$/i);
		if (suffixMatch) {
			return { main: suffixMatch[1].trim(), badge: suffixMatch[2] };
		}
		return { main: withoutFlip, badge: isFlipMonster ? 'FLIP' : '' };
	});

	const hpValue = $derived(display.hp ?? 70);
	const abilities = $derived(display.abilities?.slice(0, 1) ?? []);
	const attacks = $derived((display.attacks ?? []).slice(0, 2));
	const weaknesses = $derived(display.weaknesses ?? []);
	const resistances = $derived(display.resistances ?? []);
	const retreatCount = $derived(
		display.convertedRetreatCost ?? display.retreatCost?.length ?? 1
	);

	const hasTopTrait = $derived(isFlipMonster || abilities.length > 0);
	const isDenseLayout = $derived(
		(hasTopTrait && attacks.length >= 2) ||
			attacks.reduce((acc, a) => acc + (a.text ? 1 : 0), 0) >= 2 && hasTopTrait
	);

	const shortRarity = $derived.by(() => {
		const r = (display.rarity || '♦1').replace(/\s*\(Reverse Holo\)/i, '✦');
		if (r.length <= 5) return r;
		if (/common/i.test(r)) return '●';
		if (/uncommon/i.test(r)) return '◆';
		if (/rare/i.test(r)) return '★';
		return r.slice(0, 4);
	});

	const imgUrl = $derived(cardImageUrl(display.images.large || display.images.small));
	// 그림이 준비되기 전에는 어두운 빈칸 대신 카드 색을 보여 주고, 준비되면 부드럽게 바꾼다
	let readyUrl = $state('');
	const knownImage = $derived(isImageLoaded(imgUrl));
	const imgReady = $derived(knownImage || readyUrl === imgUrl);
	function handleImageLoad() {
		markImageLoaded(imgUrl);
		readyUrl = imgUrl;
	}
	const isGlobalSource = $derived(display.cardSource === 'global-tcg');

	let faceW = $state(0);
	const unitPx = $derived((faceW > 20 ? faceW : 160) * 0.01);

	function splitAttackText(rawText?: string): { tag: string | null; body: string } {
		if (!rawText) return { tag: null, body: '' };
		const trimmed = rawText.trim();
		const m = trimmed.match(/^\[([^\]]+)\]\s*(.*)$/);
		if (m) {
			return { tag: m[1], body: m[2] };
		}
		return { tag: null, body: trimmed };
	}

	function normalizeAttackCost(atk: CardAttack): string[] {
		if (atk.cost && atk.cost.length > 0) {
			return atk.cost.map((c) => normalizeEnergyType(c));
		}
		if (atk.convertedEnergyCost && atk.convertedEnergyCost > 0) {
			return Array(atk.convertedEnergyCost).fill('Colorless');
		}
		return [];
	}

	function shortAbilityKind(rawType?: string): string {
		if (!rawType) return '특성';
		if (rawType.includes('오라')) return '오라';
		if (rawType.includes('유언')) return '유언';
		if (rawType.includes('등장')) return '등장';
		if (rawType.includes('진화')) return '진화';
		return '특성';
	}

	const ORB_PALETTE: Record<string, { bg: string; rim: string; fg: string }> = {
		Fire: { bg: 'radial-gradient(circle at 32% 28%, #fca5a5, #ef4444 58%, #991b1b)', rim: '#7f1d1d', fg: '#1c0606' },
		Water: { bg: 'radial-gradient(circle at 32% 28%, #bae6fd, #0ea5e9 58%, #0369a1)', rim: '#0c4a6e', fg: '#041e30' },
		Grass: { bg: 'radial-gradient(circle at 32% 28%, #bbf7d0, #22c55e 58%, #15803d)', rim: '#14532d', fg: '#052410' },
		Lightning: { bg: 'radial-gradient(circle at 32% 28%, #fef9c3, #facc15 58%, #ca8a04)', rim: '#854d0e', fg: '#1f1502' },
		Psychic: { bg: 'radial-gradient(circle at 32% 28%, #f3e8ff, #a855f7 58%, #6b21a8)', rim: '#4c1d95', fg: '#1a062e' },
		Fighting: { bg: 'radial-gradient(circle at 32% 28%, #fed7aa, #ea580c 58%, #9a3412)', rim: '#7c2d12', fg: '#210a03' },
		Darkness: { bg: 'radial-gradient(circle at 32% 28%, #64748b, #1e293b 62%, #090d16)', rim: '#0f172a', fg: '#f1f5f9' },
		Metal: { bg: 'radial-gradient(circle at 32% 28%, #f8fafc, #94a3b8 60%, #475569)', rim: '#334155', fg: '#0f172a' },
		Dragon: { bg: 'radial-gradient(circle at 32% 28%, #fde68a, #d97706 58%, #78350f)', rim: '#78350f', fg: '#1c0f02' },
		Fairy: { bg: 'radial-gradient(circle at 32% 28%, #fbcfe8, #ec4899 58%, #9d174d)', rim: '#831843', fg: '#260514' },
		Colorless: { bg: 'radial-gradient(circle at 32% 28%, #ffffff, #e2e8f0 62%, #94a3b8)', rim: '#64748b', fg: '#1e293b' }
	};

	function getOrbStyle(elem: string) {
		const norm = normalizeEnergyType(elem);
		return ORB_PALETTE[norm] ?? ORB_PALETTE.Colorless;
	}
</script>

{#snippet energyOrb(elem: string, sizeClass = 'md')}
	{@const norm = normalizeEnergyType(elem)}
	{@const pal = getOrbStyle(norm)}
	<span
		class="e-orb orb-{sizeClass}"
		style="background:{pal.bg}; border-color:{pal.rim}; color:{pal.fg};"
		title={norm}
	>
		<svg viewBox="0 0 20 20" aria-hidden="true">
			{#if norm === 'Fire'}
				<path fill="currentColor" d="M10.8 2.3c.3 2.5-1.6 3.7-1.2 5.7.3 1.2 1.7 1.6 2.2.4.7 1.2 1.2 2.7.7 4.4-.6 2.2-2.6 3.5-4.8 3.1-2.3-.4-3.7-2.6-3.1-5 .5-2.1 2.4-3.3 3.2-5.3.5-1.2.4-2.3 3-3.3z" />
			{:else if norm === 'Water'}
				<path fill="currentColor" d="M10 2.4C7.3 6.2 4.8 9.2 4.8 12.2a5.2 5.2 0 0 0 10.4 0c0-3-2.5-6-5.2-9.8zm-1.7 11.4c-.9-.5-1.4-1.5-1.3-2.6.7 1.1 1.6 1.8 2.8 2.1-.4.5-.9.7-1.5.5z" />
			{:else if norm === 'Grass'}
				<path fill="currentColor" d="M15.6 4.2C9.5 4.1 5.1 7.2 4.6 12.4c-.2 1.6.4 2.8 1.2 3.6l2.9-4.7c.3-.4.9-.2.7.3l-2.1 4.8c4.8.3 8.2-3.4 8.3-12.2z" />
			{:else if norm === 'Lightning'}
				<path fill="currentColor" d="M11.6 2.2 5.2 10.7h4.2l-1.1 7.1 6.5-8.6h-4.3l1.1-7z" />
			{:else if norm === 'Psychic'}
				<path fill="currentColor" d="M10 4.5c-3.9 0-6.8 3-7.6 5.5.8 2.5 3.7 5.5 7.6 5.5s6.8-3 7.6-5.5c-.8-2.5-3.7-5.5-7.6-5.5zm0 8.4a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8zm0-4.4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" />
			{:else if norm === 'Fighting'}
				<path fill="currentColor" d="M6.4 6.2c0-.9.7-1.6 1.6-1.6.5 0 .9.2 1.2.6.3-.5.9-.8 1.5-.8.8 0 1.4.5 1.6 1.2.9.1 1.6.9 1.6 1.8v3.5c0 2.7-2 4.7-4.6 4.7-2.4 0-4.3-1.7-4.5-4l-.3-2.4c-.1-.9.6-1.7 1.5-1.7h.4V6.2z" />
			{:else if norm === 'Darkness'}
				<path fill="currentColor" d="M12.9 3.4a6.7 6.7 0 1 0 3.7 10.6 5.6 5.6 0 0 1-3.7-10.6z" />
			{:else if norm === 'Metal'}
				<path fill="currentColor" d="M10 2.8 16.5 14.5H3.5L10 2.8zm0 4.5-3 5.2h6l-3-5.2z" />
			{:else if norm === 'Dragon'}
				<path fill="currentColor" d="M14.8 4.2c-3.2-.5-6.4 1.1-8.2 3.8l2.7.5-3.5 3.7 2.9.3-2.2 4.1c4.5-1.1 8.4-4.5 9.6-9.1l-2.3-.4 1-2.9z" />
			{:else}
				<path fill="currentColor" d="m10 2.7 1.8 4.6 4.9.3-3.8 3.1 1.3 4.8L10 12.9l-4.2 2.6 1.3-4.8-3.8-3.1 4.9-.3L10 2.7z" />
			{/if}
		</svg>
	</span>
{/snippet}

<div
	class="poke-face type-{typeKey}"
	class:is-ex={isExCard}
	class:is-fullart={isFullArt}
	class:img-pending={!imgReady}
	class:is-flip={isFlipMonster}
	bind:clientWidth={faceW}
	style="--u:{unitPx}px;"
>
	{#if isFullArt}
		<img class="fullart-bg" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" aria-hidden="true" />
		<div
			class="fullart-scrim"
			class:printed-ability={abilities[0]?.type === '특성'}
			aria-hidden="true"
		></div>
	{/if}

	<div class="card-sheet">
		<!-- 1. 상단 스테이지 · 포켓몬 이름 · HP · 주 속성 -->
		<header class="card-header">
			<div class="header-left">
				<span class="stage-pill" class:flip-pill={isFlipMonster}>{stageLabel}</span>
				<strong class="poke-title">{parsedTitle.main}</strong>
				{#if parsedTitle.badge}
					<span class="suffix-badge" class:flip-tag={parsedTitle.badge === 'FLIP'}>
						{parsedTitle.badge}
					</span>
				{/if}
			</div>
			<div class="header-right">
				<span class="hp-block">
					<small>HP</small><strong>{hpValue}</strong>
				</span>
				{@render energyOrb(primaryType, 'lg')}
			</div>
		</header>

		<!-- 2. 포켓몬 순수 일러스트 창 (원본 구형 스탯 텍스트 완전 배제 크롭) -->
		{#if isFullArt}
			<div class="fullart-window">
				{#if display.evolvesFrom}
					<span class="evo-tag">{display.evolvesFrom} 진화</span>
				{/if}
				{#if rawTac?.cpCost}
					<span class="cp-chip">{rawTac.cpCost} CP</span>
				{/if}
			</div>
		{:else}
			<div class="art-window">
				<img
					class="art-img"
					class:global-crop={isGlobalSource}
					src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad}
					alt={display.name}
				/>
				<div class="art-inner-rim"></div>
				{#if display.evolvesFrom}
					<span class="evo-tag">{display.evolvesFrom} 진화</span>
				{/if}
				{#if rawTac?.cpCost}
					<span class="cp-chip">{rawTac.cpCost} CP</span>
				{/if}
			</div>
		{/if}

		<!-- 3. 특성 / 플립 효과 & 리밸런싱된 기술 목록 -->
		<div class="moves-sheet" class:dense={isDenseLayout}>
			{#if isFlipMonster && rawTac}
				<div class="trait-box flip-trait">
					<div class="trait-head">
						<span class="trait-badge flip">🔄 FLIP</span>
						<strong class="trait-name">{rawTac.flipTitle ?? '리버스 기습'}</strong>
					</div>
					<p class="trait-desc">
						{rawTac.flipEffect}
						{#if rawTac.activeFlipBonus}
							<span class="active-bonus">✦반전: {rawTac.activeFlipBonus}</span>
						{/if}
					</p>
				</div>
			{:else if rawTac?.fossil}
				<div class="trait-box ability-trait">
					<div class="trait-head"><span class="trait-badge ability">화석</span></div>
					<p class="trait-desc">{display.trainerEffect}</p>
				</div>
			{:else if abilities.length > 0}
				{@const ab = abilities[0]}
				<div class="trait-box ability-trait">
					<div class="trait-head">
						<span class="trait-badge ability">{shortAbilityKind(ab.type)}</span>
						<strong class="trait-name">{ab.name}</strong>
					</div>
					<p class="trait-desc">{ab.text}</p>
				</div>
			{/if}

			<div class="attacks-list">
				{#each attacks as atk, idx (`${atk.name}-${idx}`)}
					{@const costList = normalizeAttackCost(atk)}
					{@const parsedText = splitAttackText(atk.text)}
					<div class="atk-item">
						<div class="atk-main-row">
							<div class="atk-costs">
								{#if costList.length > 0}
									{#each costList as cType, ci (ci)}
										{@render energyOrb(cType, isDenseLayout ? 'xs' : 'sm')}
									{/each}
								{:else}
									<span class="free-cost-dot" title="0 에너지">○</span>
								{/if}
							</div>
							<strong class="atk-name">{atk.name}</strong>
							{#if atk.damage}
								<span class="atk-dmg">{atk.damage}</span>
							{/if}
						</div>
						{#if parsedText.tag || parsedText.body}
							<p class="atk-text">
								{#if parsedText.tag}
									<span class="atk-tag">{parsedText.tag}</span>
								{/if}
								{parsedText.body}
							</p>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<!-- 4. 하단 다중 약점 · 저항 · 후퇴 & 카드 번호 푸터 -->
		<div class="bottom-zone">
			<div class="stats-strip" class:has-res={resistances.length > 0}>
				<div class="stat-pill weak-pill">
					<span class="stat-lbl">약점</span>
					{#if weaknesses.length > 0}
						<span class="weak-orbs">
							{#each weaknesses as w, wi (`${w.type}-${wi}`)}
								{@render energyOrb(w.type, 'xs')}
							{/each}
						</span>
						<strong class="stat-val">{weaknesses[0]?.value || '+20'}</strong>
					{:else}
						<span class="stat-none">—</span>
					{/if}
				</div>

				{#if resistances.length > 0}
					<div class="stat-pill res-pill">
						<span class="stat-lbl">저항</span>
						{@render energyOrb(resistances[0].type, 'xs')}
						<strong class="stat-val">{resistances[0].value || '-20'}</strong>
					</div>
				{/if}

				<div class="stat-pill retreat-pill">
					<span class="stat-lbl">후퇴</span>
					{#if retreatCount > 0}
						<span class="retreat-orbs">
							{#each Array(Math.min(retreatCount, 4)) as _, ri (ri)}
								{@render energyOrb('Colorless', 'xs')}
							{/each}
						</span>
					{:else}
						<strong class="stat-free">0</strong>
					{/if}
				</div>
			</div>

			<footer class="card-foot">
				<span class="foot-left">
					{#if isExCard}
						<em class="ex-rule-chip">ex 기절 시 프라이즈 2장</em>
					{:else}
						Illus. {display.artist || 'Poké-Holo'}
					{/if}
				</span>
				<span class="foot-right">{display.setId} {display.number} · {shortRarity}</span>
			</footer>
		</div>
	</div>
</div>

<style>
	.poke-face {
		--sheet-top: #e2e8f0;
		--sheet-mid: #f8fafc;
		--sheet-bot: #cbd5e1;
		--sheet-border: rgba(71, 85, 105, 0.36);
		--ink-main: #131826;
		--ink-sub: #334155;
		--ink-muted: #526075;
		--accent: #475569;
		--pill-bg: rgba(255, 255, 255, 0.78);

		position: relative;
		width: 100%;
		height: 100%;
		aspect-ratio: var(--card-aspect, 0.718);
		border-radius: var(--card-radius, 4.55% / 3.5%);
		overflow: hidden;
		padding: calc(var(--u) * 3.5);
		font-family: 'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif;
		color: var(--ink-main);
		text-align: left;
		background: linear-gradient(142deg, #edf2f7 0%, #bcc8d8 34%, #f6f9fc 68%, #aebccc 100%);
		box-shadow: inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.78);
		user-select: none;
	}

	.poke-face.is-ex {
		background: linear-gradient(142deg, #fef08a 0%, #d97706 32%, #fef9c3 66%, #92400e 100%);
	}
	.poke-face.is-flip {
		background: linear-gradient(142deg, #e9d5ff 0%, #9333ea 34%, #fae8ff 68%, #6b21a8 100%);
	}

	/* 속성별 정통 포켓몬 카드 시트 팔레트 */
	.type-fire {
		--sheet-top: #fecaca;
		--sheet-mid: #fff1f2;
		--sheet-bot: #fda4af;
		--sheet-border: rgba(220, 38, 38, 0.34);
		--accent: #b91c1c;
	}
	.type-water {
		--sheet-top: #bae6fd;
		--sheet-mid: #f0f9ff;
		--sheet-bot: #93c5fd;
		--sheet-border: rgba(2, 132, 199, 0.34);
		--accent: #0369a1;
	}
	.type-grass {
		--sheet-top: #bbf7d0;
		--sheet-mid: #f0fdf4;
		--sheet-bot: #86efac;
		--sheet-border: rgba(22, 163, 74, 0.34);
		--accent: #15803d;
	}
	.type-lightning {
		--sheet-top: #fef08a;
		--sheet-mid: #fefce8;
		--sheet-bot: #fde047;
		--sheet-border: rgba(202, 138, 4, 0.38);
		--accent: #a16207;
	}
	.type-psychic {
		--sheet-top: #e9d5ff;
		--sheet-mid: #faf5ff;
		--sheet-bot: #d8b4fe;
		--sheet-border: rgba(147, 51, 234, 0.34);
		--accent: #7e22ce;
	}
	.type-fighting {
		--sheet-top: #fed7aa;
		--sheet-mid: #fff7ed;
		--sheet-bot: #fdba74;
		--sheet-border: rgba(194, 65, 12, 0.36);
		--accent: #9a3412;
	}
	.type-darkness {
		--sheet-top: #263248;
		--sheet-mid: #1a2436;
		--sheet-bot: #111827;
		--sheet-border: rgba(148, 163, 184, 0.32);
		--ink-main: #f8fafc;
		--ink-sub: #cbd5e1;
		--ink-muted: #94a3b8;
		--accent: #38bdf8;
		--pill-bg: rgba(15, 23, 42, 0.72);
	}
	.type-metal {
		--sheet-top: #cbd5e1;
		--sheet-mid: #f1f5f9;
		--sheet-bot: #94a3b8;
		--sheet-border: rgba(71, 85, 105, 0.4);
		--accent: #334155;
	}
	.type-dragon {
		--sheet-top: #fde68a;
		--sheet-mid: #fffbeb;
		--sheet-bot: #fcd34d;
		--sheet-border: rgba(180, 83, 9, 0.38);
		--accent: #92400e;
	}

	.fullart-bg,
	.fullart-scrim,
	.art-img {
		transition: opacity 0.16s ease-out;
	}
	.img-pending .fullart-bg,
	.img-pending .fullart-scrim,
	.img-pending .art-img {
		opacity: 0;
	}
	.img-pending.is-fullart {
		background: linear-gradient(160deg, #94a3b8, #475569 55%, #334155);
	}

	.fullart-bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
		z-index: 0;
	}

	/* 풀아트: 원본 카드에 인쇄된 이름·기술 글자를 덮되 그림은 자연스럽게 이어지게 한다 */
	.fullart-scrim {
		--scrim-from: 47%;
		--scrim-mid: 56%;
		--scrim-full: 62%;
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 0;
		background:
			linear-gradient(180deg, rgba(10, 14, 26, 0.98) 0%, rgba(10, 14, 26, 0.97) 9%, transparent 14.5%),
			linear-gradient(
				180deg,
				transparent var(--scrim-from),
				rgba(10, 14, 26, 0.88) var(--scrim-mid),
				rgba(10, 14, 26, 0.985) var(--scrim-full)
			);
	}
	/* 원본 카드에 특성이 인쇄된 카드는 글자가 더 위에서 시작한다 */
	.fullart-scrim.printed-ability {
		--scrim-from: 43%;
		--scrim-mid: 51%;
		--scrim-full: 54%;
	}


	.card-sheet {
		position: relative;
		z-index: 1;
		width: 100%;
		height: 100%;
		border-radius: calc(var(--u) * 2.4);
		padding: calc(var(--u) * 1.9) calc(var(--u) * 2.5) calc(var(--u) * 1.6);
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.15);
		background:
			radial-gradient(circle at 86% 6%, rgba(255, 255, 255, 0.55), transparent 40%),
			linear-gradient(180deg, var(--sheet-top) 0%, var(--sheet-mid) 46%, var(--sheet-bot) 100%);
		border: calc(var(--u) * 0.38) solid var(--sheet-border);
		box-shadow: inset 0 calc(var(--u) * 0.35) calc(var(--u) * 1.1) rgba(255, 255, 255, 0.65);
	}

	.is-fullart .card-sheet {
		background: transparent;
		border-color: rgba(255, 255, 255, 0.42);
		box-shadow: none;
		--ink-main: #f8fafc;
		--ink-sub: #e2e8f0;
		--ink-muted: #cbd5e1;
		--pill-bg: rgba(15, 23, 42, 0.82);
	}

	/* 1. 상단 헤더 */
	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		min-height: calc(var(--u) * 6.8);
	}
	.header-left {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1.1);
		min-width: 0;
		flex: 1;
	}
	.stage-pill {
		flex-shrink: 0;
		font-size: calc(var(--u) * 2.45);
		font-weight: 900;
		letter-spacing: -0.02em;
		padding: calc(var(--u) * 0.28) calc(var(--u) * 1.35);
		border-radius: calc(var(--u) * 0.9);
		background: linear-gradient(180deg, #ffffff 0%, #dbe4ef 100%);
		color: #1e293b;
		border: calc(var(--u) * 0.28) solid rgba(71, 85, 105, 0.38);
		box-shadow: 0 calc(var(--u) * 0.25) calc(var(--u) * 0.6) rgba(15, 23, 42, 0.12);
	}
	.stage-pill.flip-pill {
		background: linear-gradient(135deg, #7e22ce, #4c1d95);
		color: #fff;
		border-color: rgba(233, 213, 255, 0.5);
	}
	.poke-title {
		font-size: calc(var(--u) * 4.55);
		font-weight: 900;
		letter-spacing: -0.035em;
		line-height: 1.08;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--ink-main);
	}
	.suffix-badge {
		flex-shrink: 0;
		font-size: calc(var(--u) * 3.15);
		font-weight: 900;
		font-style: italic;
		padding: calc(var(--u) * 0.1) calc(var(--u) * 1.05);
		border-radius: calc(var(--u) * 0.8);
		background: linear-gradient(135deg, #fef08a, #f59e0b 55%, #b45309);
		color: #1c1104;
		box-shadow: 0 calc(var(--u) * 0.25) calc(var(--u) * 0.7) rgba(180, 83, 9, 0.35);
	}
	.suffix-badge.flip-tag {
		font-style: normal;
		font-size: calc(var(--u) * 2.4);
		background: linear-gradient(135deg, #c084fc, #7e22ce);
		color: #fff;
	}
	.header-right {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 0.9);
		flex-shrink: 0;
	}
	.hp-block {
		display: inline-flex;
		align-items: baseline;
		gap: calc(var(--u) * 0.35);
		color: var(--ink-main);
	}
	.hp-block small {
		font-size: calc(var(--u) * 2.35);
		font-weight: 900;
		letter-spacing: -0.02em;
		opacity: 0.82;
	}
	.hp-block strong {
		font-size: calc(var(--u) * 4.95);
		font-weight: 900;
		letter-spacing: -0.04em;
		line-height: 1;
	}

	/* 2. 일러스트 창 */
	.art-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.72 / 1;
		flex-shrink: 0;
		border-radius: calc(var(--u) * 1.6);
		overflow: hidden;
		background: var(--sheet-bot);
		border: calc(var(--u) * 0.8) solid #d4dde8;
		box-shadow:
			0 calc(var(--u) * 0.5) calc(var(--u) * 1.3) rgba(15, 23, 42, 0.2),
			inset 0 0 0 calc(var(--u) * 0.3) rgba(255, 255, 255, 0.7);
	}
	.is-ex .art-window {
		border-color: #eab308;
	}
	.is-flip .art-window {
		border-color: #c084fc;
	}
	.art-img {
		position: absolute;
		left: -11.75%;
		top: calc(var(--u) * -20.2);
		width: 123.5%;
		max-width: none;
		height: auto;
		filter: contrast(1.03) saturate(1.06);
		pointer-events: none;
	}
	.art-img.global-crop {
		left: -10.5%;
		top: calc(var(--u) * -19.2);
		width: 121%;
	}
	.art-inner-rim {
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 calc(var(--u) * 2.4) rgba(15, 23, 42, 0.18);
		pointer-events: none;
	}
	.fullart-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.78 / 1;
		flex-shrink: 0;
	}
	.evo-tag {
		position: absolute;
		top: calc(var(--u) * 1.1);
		right: calc(var(--u) * 1.2);
		font-size: calc(var(--u) * 2.2);
		font-weight: 800;
		padding: calc(var(--u) * 0.2) calc(var(--u) * 1.2);
		border-radius: 99px;
		background: rgba(15, 23, 42, 0.78);
		color: #f8fafc;
		border: calc(var(--u) * 0.22) solid rgba(255, 255, 255, 0.38);
	}
	.cp-chip {
		position: absolute;
		bottom: calc(var(--u) * 1);
		right: calc(var(--u) * 1.1);
		font-size: calc(var(--u) * 2.4);
		font-weight: 900;
		padding: calc(var(--u) * 0.2) calc(var(--u) * 1.3);
		border-radius: 99px;
		background: rgba(88, 28, 135, 0.86);
		color: #faf5ff;
		border: calc(var(--u) * 0.25) solid rgba(233, 213, 255, 0.55);
	}

	/* 3. 특성 & 기술 본문 */
	.moves-sheet {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: calc(var(--u) * 1.85);
		padding: calc(var(--u) * 0.6) calc(var(--u) * 0.4) calc(var(--u) * 1.9);
		overflow: hidden;
	}
	.moves-sheet.dense {
		gap: calc(var(--u) * 0.95);
		padding: calc(var(--u) * 0.3) calc(var(--u) * 0.3) calc(var(--u) * 0.9);
	}
	.is-fullart .moves-sheet {
		justify-content: flex-end;
		padding: 0 calc(var(--u) * 0.8) calc(var(--u) * 1.2);
	}

	.trait-box {
		border-radius: calc(var(--u) * 1.3);
		padding: calc(var(--u) * 0.85) calc(var(--u) * 1.2);
		background: var(--pill-bg);
		border: calc(var(--u) * 0.28) solid rgba(185, 28, 28, 0.28);
	}
	.dense .trait-box {
		padding: calc(var(--u) * 0.6) calc(var(--u) * 1);
	}
	.trait-box.flip-trait {
		border-color: rgba(126, 34, 206, 0.38);
		background: linear-gradient(90deg, rgba(168, 85, 247, 0.15), var(--pill-bg));
	}
	.trait-head {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 0.9);
		margin-bottom: calc(var(--u) * 0.3);
	}
	.trait-badge {
		font-size: calc(var(--u) * 2.15);
		font-weight: 900;
		padding: calc(var(--u) * 0.12) calc(var(--u) * 1.05);
		border-radius: calc(var(--u) * 0.65) calc(var(--u) * 1.4) calc(var(--u) * 0.65) calc(var(--u) * 1.4);
		color: #fff;
		flex-shrink: 0;
	}
	.trait-badge.ability {
		background: linear-gradient(135deg, #dc2626, #991b1b);
	}
	.trait-badge.flip {
		background: linear-gradient(135deg, #9333ea, #581c87);
	}
	.trait-name {
		font-size: calc(var(--u) * 2.95);
		font-weight: 900;
		color: #b91c1c;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.type-darkness .trait-name,
	.is-fullart .trait-name {
		color: #fca5a5;
	}
	.flip-trait .trait-name {
		color: #6b21a8;
	}
	.type-darkness .flip-trait .trait-name,
	.is-fullart .flip-trait .trait-name {
		color: #e9d5ff;
	}
	.trait-desc {
		margin: 0;
		font-size: calc(var(--u) * 2.38);
		line-height: 1.28;
		font-weight: 650;
		color: var(--ink-sub);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		word-break: keep-all;
	}
	.dense .trait-desc {
		font-size: calc(var(--u) * 2.2);
		line-height: 1.22;
	}
	.active-bonus {
		font-weight: 800;
		color: #7e22ce;
		margin-left: calc(var(--u) * 0.4);
	}
	.is-fullart .active-bonus {
		color: #d8b4fe;
	}

	.attacks-list {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.15);
	}
	.dense .attacks-list {
		gap: calc(var(--u) * 0.65);
	}
	.atk-item {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.35);
	}
	.atk-item + .atk-item {
		border-top: calc(var(--u) * 0.25) solid rgba(100, 116, 139, 0.22);
		padding-top: calc(var(--u) * 0.9);
	}
	.dense .atk-item + .atk-item {
		padding-top: calc(var(--u) * 0.55);
	}
	.atk-main-row {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1.1);
	}
	.atk-costs {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--u) * 0.45);
		flex-shrink: 0;
	}
	.free-cost-dot {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: calc(var(--u) * 3.6);
		height: calc(var(--u) * 3.6);
		font-size: calc(var(--u) * 2.8);
		color: var(--ink-muted);
	}
	.atk-name {
		flex: 1;
		min-width: 0;
		font-size: calc(var(--u) * 3.55);
		font-weight: 900;
		letter-spacing: -0.025em;
		color: var(--ink-main);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dense .atk-name {
		font-size: calc(var(--u) * 3.15);
	}
	.atk-dmg {
		flex-shrink: 0;
		font-size: calc(var(--u) * 4.25);
		font-weight: 900;
		letter-spacing: -0.03em;
		line-height: 1;
		color: var(--ink-main);
	}
	.dense .atk-dmg {
		font-size: calc(var(--u) * 3.75);
	}
	.atk-text {
		margin: 0;
		font-size: calc(var(--u) * 2.42);
		line-height: 1.28;
		font-weight: 650;
		color: var(--ink-sub);
		word-break: keep-all;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.dense .atk-text {
		font-size: calc(var(--u) * 2.18);
		line-height: 1.2;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.atk-tag {
		display: inline-block;
		font-size: calc(var(--u) * 2.05);
		font-weight: 900;
		padding: calc(var(--u) * 0.08) calc(var(--u) * 0.85);
		margin-right: calc(var(--u) * 0.45);
		border-radius: calc(var(--u) * 0.65);
		background: var(--accent);
		color: #ffffff;
		vertical-align: middle;
	}
	.type-darkness .atk-tag,
	.is-fullart .atk-tag {
		background: #0284c7;
	}

	/* 4. 하단 다중 약점 · 저항 · 후퇴 바 */
	.bottom-zone {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.75);
		margin-top: auto;
	}
	.stats-strip {
		display: grid;
		grid-template-columns: 1.15fr 0.85fr;
		gap: calc(var(--u) * 1);
	}
	.stats-strip.has-res {
		grid-template-columns: 1.15fr 0.9fr 0.85fr;
		gap: calc(var(--u) * 0.65);
	}
	.stat-pill {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 0.65);
		background: var(--pill-bg);
		border: calc(var(--u) * 0.25) solid rgba(100, 116, 139, 0.28);
		border-radius: 99px;
		padding: calc(var(--u) * 0.42) calc(var(--u) * 1.1);
		min-height: calc(var(--u) * 4.8);
	}
	.stat-lbl {
		font-size: calc(var(--u) * 2.15);
		font-weight: 800;
		color: var(--ink-muted);
		letter-spacing: -0.02em;
	}
	.weak-orbs,
	.retreat-orbs {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--u) * 0.35);
	}
	.stat-val,
	.stat-free {
		font-size: calc(var(--u) * 2.55);
		font-weight: 900;
		color: var(--ink-main);
		letter-spacing: -0.02em;
	}
	.stat-none {
		font-size: calc(var(--u) * 2.3);
		font-weight: 700;
		color: var(--ink-muted);
	}

	.card-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		font-size: calc(var(--u) * 2.05);
		font-weight: 700;
		color: var(--ink-muted);
		padding: 0 calc(var(--u) * 0.35);
	}
	.foot-left {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot-right {
		flex-shrink: 0;
		font-weight: 800;
	}
	.ex-rule-chip {
		font-style: normal;
		font-weight: 800;
		color: #b45309;
	}
	.type-darkness .ex-rule-chip,
	.is-fullart .ex-rule-chip {
		color: #fcd34d;
	}

	/* 정품 스타일 원형 에너지 구슬 */
	.e-orb {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		border-style: solid;
		box-shadow:
			inset 0 calc(var(--u) * 0.25) calc(var(--u) * 0.45) rgba(255, 255, 255, 0.55),
			0 calc(var(--u) * 0.2) calc(var(--u) * 0.45) rgba(15, 23, 42, 0.25);
		flex-shrink: 0;
	}
	.e-orb svg {
		width: 68%;
		height: 68%;
	}
	.orb-lg {
		width: calc(var(--u) * 5.7);
		height: calc(var(--u) * 5.7);
		border-width: calc(var(--u) * 0.32);
	}
	.orb-sm {
		width: calc(var(--u) * 4.05);
		height: calc(var(--u) * 4.05);
		border-width: calc(var(--u) * 0.26);
	}
	.orb-xs {
		width: calc(var(--u) * 3.45);
		height: calc(var(--u) * 3.45);
		border-width: calc(var(--u) * 0.22);
	}
</style>
