<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { isImageLoaded, markImageLoaded } from '#lib/services/image-cache';
	import { getCanonicalRebalancedCard } from '#lib/domain/leveling-system';
	import { getTacticalCanonicalCard, type TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';

	let {
		card,
		deferImage = false
	}: {
		card: TcgCard;
		/** true면 아직 그림을 부르지 않는다 (화면에서 먼 카드) */
		deferImage?: boolean;
	} = $props();

	const resolved = $derived.by(() => {
		const tacCanon = getTacticalCanonicalCard(card.id.split('#')[0]);
		if (tacCanon) return { ...tacCanon, id: card.id };
		const rebCanon = getCanonicalRebalancedCard(card.id);
		if (rebCanon) return { ...rebCanon, id: card.id };
		return card;
	});

	const tac = $derived((resolved as Partial<TacticalCard>).tactical);
	const isTrap = $derived(tac?.kind === 'trap');
	const isField = $derived(tac?.kind === 'field');
	const isSupporter = $derived(
		!isTrap &&
			!isField &&
			(resolved.subtypes ?? []).some((s) => s === '서포트' || /supporter/i.test(s))
	);
	const isTool = $derived(
		!isTrap &&
			!isField &&
			!isSupporter &&
			(resolved.subtypes ?? []).some((s) => s.includes('도구') || /tool/i.test(s))
	);
	const isFullArt = $derived(
		!isTrap &&
			!isField &&
			(Boolean(resolved.holo?.isGallery) || /^[★👑]|왕관/i.test(resolved.rarity || ''))
	);

	const tier = $derived.by(() => {
		if (isTrap) return tac?.trapTier ?? 'normal';
		if (isField) return 'field';
		if (isSupporter) return 'supporter';
		if (isTool) return 'tool';
		return 'item';
	});

	const showCp = $derived(isTrap || isField);
	const cp = $derived(tac?.cpCost ?? 4);
	const cleanName = $derived(resolved.name.replace(/^👑\s*/, ''));

	const triggerLabel = $derived.by(() => {
		if (isTrap) {
			const trig = tac?.trapTrigger;
			if (trig === 'on-attack') return '공격 선언 시 발동';
			if (trig === 'on-summon') return '상대 소환 시 발동';
			return '프리체인 발동';
		}
		if (isField) return '공유 필드 · 지형 공명';
		if (isSupporter) return '서포트 효과';
		if (isTool) return '포켓몬의 도구 효과';
		return '아이템 효과';
	});

	const tierMeta = $derived.by(() => {
		if (isTrap) {
			if (tier === 'ultra') return { kind: 'ACE 함정', stars: '★★★' };
			if (tier === 'rare') return { kind: '레어 함정', stars: '★★' };
			return { kind: '함정', stars: '★' };
		}
		if (isField) return { kind: '필드', stars: resolved.rarity || '♦2' };
		if (isSupporter) return { kind: '서포트', stars: resolved.rarity || '♦2' };
		if (isTool) return { kind: '도구', stars: resolved.rarity || '♦2' };
		return { kind: '아이템', stars: resolved.rarity || '♦1' };
	});

	const ruleTipText = $derived.by(() => {
		if (isTrap) return '함정 존에 뒷면으로 세트하며 다음 차례부터 발동할 수 있다.';
		if (isField) return '필드 존에 앞면으로 발동하며 양측 지형 공명을 활성화한다.';
		if (isSupporter) return '서포트는 자신의 차례에 1장만 사용할 수 있다.';
		if (isTool) return '자신의 포켓몬에게 붙여서 효과를 부여한다.';
		return '자신의 차례에 몇 장이라도 사용할 수 있다.';
	});

	const cleanEffect = $derived(
		(tac?.trapEffect ?? resolved.trainerEffect ?? '').replace(/^\[[^\]]+\]\s*/, '').trim()
	);
	const artistLabel = $derived(
		!isTrap ? `Illus. ${resolved.artist || 'Poké-Holo Studio'}` : 'Illus. Poké-Holo Studio'
	);
	const imgUrl = $derived(cardImageUrl(resolved.images.large || resolved.images.small));
	// 그림이 준비되기 전에는 어두운 빈칸 대신 카드 색을 보여 주고, 준비되면 부드럽게 바꾼다
	let readyUrl = $state('');
	const knownImage = $derived(isImageLoaded(imgUrl));
	const imgReady = $derived(knownImage || readyUrl === imgUrl);
	function handleImageLoad() {
		markImageLoaded(imgUrl);
		readyUrl = imgUrl;
	}
	let faceW = $state(0);
	const unitPx = $derived((faceW > 20 ? faceW : 160) * 0.01);
</script>

<div
	class="trap-face tier-{tier}"
	class:is-fullart={isFullArt}
	class:img-pending={!imgReady}
	bind:clientWidth={faceW}
	style="--u:{unitPx}px;"
>
	{#if isFullArt}
		<img class="fullart-bg" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" aria-hidden="true" />
		<div class="fullart-scrim" aria-hidden="true"></div>
	{/if}
	<div class="card-sheet">
		<header class="card-header">
			<div class="header-top-row">
				<span class="kind-tag">{tierMeta.kind}</span>
				<span class="sub-supertype">트레이너스</span>
			</div>
			<div class="header-title-row">
				<strong class="card-title">{cleanName}</strong>
				{#if showCp}
					<span class="cp-badge">{cp}<small>CP</small></span>
				{/if}
			</div>
		</header>

		{#if isFullArt}
			<div class="fullart-spacer"></div>
		{:else}
			<div class="art-window">
				<img class="art-img" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt={cleanName} />
				<div class="art-inner-rim"></div>
			</div>
		{/if}

		<div class="effect-sheet">
			<div class="trigger-row">
				<span class="trigger-tag">◆ {triggerLabel}</span>
				{#if tac?.aceLimitOne}
					<span class="ace-tag">ACE · 1장 제한</span>
				{/if}
			</div>
			{#if cleanEffect}
				<p class="effect-body" class:long={cleanEffect.length > 100}>{cleanEffect}</p>
			{:else}
				<div class="effect-crop-box">
					<img class="effect-crop-img" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" />
				</div>
			{/if}
			<div class="rule-strip">{ruleTipText}</div>
			<footer class="card-foot">
				<span>{artistLabel}</span>
				<span>{resolved.number}{!isTrap ? ` · ${tierMeta.stars}` : ` · ${tierMeta.stars}`}</span>
			</footer>
		</div>
	</div>
</div>

<style>
	.trap-face {
		position: relative;
		width: 100%;
		height: 100%;
		aspect-ratio: var(--card-aspect, 0.718);
		border-radius: var(--card-radius, 4.55% / 3.5%);
		overflow: hidden;
		padding: calc(var(--u) * 3.8);
		font-family: 'Pretendard Variable', -apple-system, sans-serif;
		color: #1b172c;
		text-align: left;
		background: linear-gradient(142deg, #e8edf4 0%, #c1ccd9 34%, #f2f6fb 68%, #b2bfce 100%);
		box-shadow: inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.7);
	}
	.trap-face.tier-ultra {
		background: linear-gradient(142deg, #fef3c7 0%, #eab308 35%, #fef9c3 68%, #ca8a04 100%);
	}
	.card-sheet {
		width: 100%;
		height: 100%;
		border-radius: calc(var(--u) * 2.5);
		padding: calc(var(--u) * 2.4) calc(var(--u) * 3) calc(var(--u) * 1.9);
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.7);
		background:
			radial-gradient(circle at 82% 8%, rgba(217, 70, 239, 0.22), transparent 42%),
			linear-gradient(180deg, #e7d5f3 0%, #f5effb 42%, #efe6f8 78%, #e1d1f0 100%);
		border: calc(var(--u) * 0.4) solid rgba(107, 33, 168, 0.28);
		box-shadow: inset 0 calc(var(--u) * 0.4) calc(var(--u) * 1.2) rgba(255, 255, 255, 0.75);
	}
	.tier-rare .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(99, 102, 241, 0.26), transparent 44%),
			linear-gradient(180deg, #d7def7 0%, #f1f4fc 42%, #e8ecf9 78%, #d4dcf2 100%);
		border-color: rgba(67, 56, 202, 0.3);
	}
	.tier-ultra .card-sheet {
		background:
			radial-gradient(circle at 80% 8%, rgba(245, 158, 11, 0.28), transparent 44%),
			linear-gradient(180deg, #f5e2ba 0%, #fcf7ea 42%, #f7edd6 78%, #ebd6ad 100%);
		border-color: rgba(180, 83, 9, 0.36);
	}
	.tier-item .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(14, 165, 233, 0.22), transparent 44%),
			linear-gradient(180deg, #d5ecfa 0%, #f4fafe 42%, #ebf5fc 78%, #d4ebfa 100%);
		border-color: rgba(2, 132, 199, 0.3);
	}
	.tier-supporter .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(249, 115, 22, 0.24), transparent 44%),
			linear-gradient(180deg, #fed7aa 0%, #fff7ed 42%, #ffedd5 78%, #fdba74 100%);
		border-color: rgba(194, 65, 12, 0.32);
	}
	.tier-field .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(16, 185, 129, 0.25), transparent 44%),
			linear-gradient(180deg, #bbf7d0 0%, #f0fdf4 42%, #dcfce7 78%, #a7f3d0 100%);
		border-color: rgba(5, 150, 105, 0.34);
	}
	.tier-tool .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(139, 92, 246, 0.22), transparent 44%),
			linear-gradient(180deg, #ddd6fe 0%, #f5f3ff 42%, #ede9fe 78%, #c4b5fd 100%);
		border-color: rgba(109, 40, 217, 0.3);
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
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 0;
		background:
			linear-gradient(180deg, rgba(10, 14, 26, 0.97) 0%, rgba(10, 14, 26, 0.96) 14%, transparent 20%),
			linear-gradient(180deg, transparent 47%, rgba(10, 14, 26, 0.84) 56%, rgba(10, 14, 26, 0.97) 63%, rgba(10, 14, 26, 0.98) 100%);
	}
	.is-fullart .card-sheet {
		position: relative;
		z-index: 1;
		background: transparent;
		border-color: rgba(255, 255, 255, 0.4);
		box-shadow: none;
	}
	.is-fullart .card-title,
	.is-fullart .sub-supertype {
		color: #f8fafc;
	}
	.fullart-spacer {
		width: 100%;
		aspect-ratio: 1.72 / 1;
		flex-shrink: 0;
	}
	.is-fullart .effect-sheet {
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.trap-face.is-fullart .effect-body,
	.trap-face.is-fullart .trigger-tag,
	.trap-face.is-fullart .rule-strip,
	.trap-face.is-fullart .card-foot {
		color: #f1f5f9;
	}
	.trap-face.is-fullart .rule-strip {
		background: rgba(148, 163, 184, 0.16);
		border-color: rgba(203, 213, 225, 0.34);
	}
	.card-header {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.8);
	}
	.header-top-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.kind-tag {
		font-size: calc(var(--u) * 2.95);
		font-weight: 900;
		letter-spacing: -0.01em;
		padding: calc(var(--u) * 0.3) calc(var(--u) * 2.1);
		border-radius: calc(var(--u) * 0.9) calc(var(--u) * 2.2) calc(var(--u) * 0.9) calc(var(--u) * 2.2);
		background: linear-gradient(135deg, #a21caf, #6b21a8);
		color: #fff;
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(88, 28, 135, 0.28);
	}
	.tier-rare .kind-tag {
		background: linear-gradient(135deg, #4338ca, #1d4ed8);
	}
	.tier-ultra .kind-tag {
		background: linear-gradient(135deg, #b45309, #dc2626);
	}
	.tier-item .kind-tag {
		background: linear-gradient(135deg, #0284c7, #0369a1);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(3, 105, 161, 0.26);
	}
	.tier-supporter .kind-tag {
		background: linear-gradient(135deg, #ea580c, #c2410c);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(194, 65, 12, 0.28);
	}
	.tier-field .kind-tag {
		background: linear-gradient(135deg, #059669, #047857);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(4, 120, 87, 0.28);
	}
	.tier-tool .kind-tag {
		background: linear-gradient(135deg, #7c3aed, #5b21b6);
	}
	.sub-supertype {
		font-size: calc(var(--u) * 3.1);
		font-weight: 800;
		font-style: italic;
		letter-spacing: -0.02em;
		color: #5b4b73;
	}
	.tier-ultra .sub-supertype {
		color: #78350f;
	}
	.tier-item .sub-supertype {
		color: #335c7d;
	}
	.tier-supporter .sub-supertype {
		color: #7c2d12;
	}
	.tier-field .sub-supertype {
		color: #065f46;
	}
	.header-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1.4);
		padding: 0 calc(var(--u) * 0.4);
	}
	.card-title {
		flex: 1;
		font-size: calc(var(--u) * 4.85);
		font-weight: 900;
		letter-spacing: -0.03em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: #161124;
	}
	.cp-badge {
		font-size: calc(var(--u) * 3.45);
		font-weight: 900;
		color: #4c1d95;
		background: rgba(255, 255, 255, 0.78);
		border: calc(var(--u) * 0.38) solid rgba(126, 34, 206, 0.38);
		padding: calc(var(--u) * 0.22) calc(var(--u) * 1.45);
		border-radius: 99px;
		white-space: nowrap;
	}
	.tier-ultra .cp-badge {
		color: #92400e;
		border-color: rgba(180, 83, 9, 0.5);
	}
	.tier-field .cp-badge {
		color: #065f46;
		border-color: rgba(5, 150, 105, 0.45);
	}
	.cp-badge small {
		font-size: calc(var(--u) * 2.35);
		margin-left: calc(var(--u) * 0.25);
	}
	.art-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.66 / 1;
		flex-shrink: 0;
		border-radius: calc(var(--u) * 1.8);
		overflow: hidden;
		background: #cbd5e1;
		border: calc(var(--u) * 0.9) solid #cbd5e1;
		box-shadow:
			0 calc(var(--u) * 0.6) calc(var(--u) * 1.5) rgba(30, 20, 50, 0.22),
			inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.65);
	}
	.tier-ultra .art-window {
		border-color: #eab308;
	}
	.art-img {
		position: absolute;
		left: -10%;
		top: calc(var(--u) * -23.4);
		width: 120%;
		max-width: none;
		height: auto;
		filter: contrast(1.04) saturate(1.08);
		pointer-events: none;
	}
	.art-inner-rim {
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 calc(var(--u) * 2.6) rgba(30, 16, 60, 0.16);
		pointer-events: none;
	}
	.effect-sheet {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: calc(var(--u) * 1.2) calc(var(--u) * 0.8) 0;
		gap: calc(var(--u) * 1.2);
	}
	.trigger-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		border-bottom: calc(var(--u) * 0.3) solid rgba(107, 33, 168, 0.18);
		padding-bottom: calc(var(--u) * 0.9);
	}
	.tier-item .trigger-row {
		border-bottom-color: rgba(2, 132, 199, 0.2);
	}
	.trigger-tag {
		font-size: calc(var(--u) * 2.95);
		font-weight: 800;
		color: #6b21a8;
	}
	.tier-rare .trigger-tag {
		color: #3730a3;
	}
	.tier-ultra .trigger-tag {
		color: #92400e;
	}
	.tier-item .trigger-tag {
		color: #0369a1;
	}
	.tier-supporter .trigger-tag {
		color: #c2410c;
	}
	.tier-field .trigger-tag {
		color: #047857;
	}
	.tier-tool .trigger-tag {
		color: #6d28d9;
	}
	.ace-tag {
		font-size: calc(var(--u) * 2.55);
		font-weight: 900;
		padding: calc(var(--u) * 0.15) calc(var(--u) * 1.2);
		border-radius: 99px;
		background: linear-gradient(135deg, #dc2626, #d97706);
		color: #fff;
	}
	.effect-body {
		margin: auto 0;
		font-size: calc(var(--u) * 3.6);
		line-height: 1.42;
		font-weight: 700;
		color: #1f1933;
		word-break: keep-all;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	/* 웅, 키아웨처럼 효과 글이 긴 카드 */
	.effect-body.long {
		font-size: calc(var(--u) * 2.75);
		line-height: 1.36;
		-webkit-line-clamp: 8;
		line-clamp: 8;
	}
	.effect-crop-box {
		position: relative;
		flex: 1;
		max-height: calc(var(--u) * 37.5);
		margin: auto 0;
		min-height: 0;
		overflow: hidden;
		border-radius: calc(var(--u) * 1);
	}
	.effect-crop-img {
		position: absolute;
		left: calc(var(--u) * -8.6);
		top: calc(var(--u) * -81.5);
		width: calc(var(--u) * 102);
		max-width: none;
		height: auto;
		mix-blend-mode: multiply;
		filter: contrast(1.18) brightness(1.06);
		pointer-events: none;
	}
	.rule-strip {
		font-size: calc(var(--u) * 2.28);
		font-weight: 700;
		letter-spacing: -0.025em;
		color: #4c1d95;
		background: rgba(168, 85, 247, 0.14);
		border: calc(var(--u) * 0.28) solid rgba(126, 34, 206, 0.24);
		border-radius: calc(var(--u) * 1.1);
		padding: calc(var(--u) * 0.68) calc(var(--u) * 0.9);
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tier-ultra .rule-strip {
		color: #78350f;
		background: rgba(234, 179, 8, 0.2);
		border-color: rgba(180, 83, 9, 0.32);
	}
	.tier-item .rule-strip {
		color: #075985;
		background: rgba(14, 165, 233, 0.15);
		border-color: rgba(2, 132, 199, 0.28);
	}
	.tier-supporter .rule-strip {
		color: #7c2d12;
		background: rgba(249, 115, 22, 0.16);
		border-color: rgba(194, 65, 12, 0.28);
	}
	.tier-field .rule-strip {
		color: #065f46;
		background: rgba(16, 185, 129, 0.16);
		border-color: rgba(5, 150, 105, 0.28);
	}
	.tier-tool .rule-strip {
		color: #5b21b6;
		background: rgba(139, 92, 246, 0.15);
		border-color: rgba(109, 40, 217, 0.28);
	}
	.card-foot {
		display: flex;
		justify-content: space-between;
		font-size: calc(var(--u) * 2.2);
		font-weight: 600;
		color: #64567a;
		padding: 0 calc(var(--u) * 0.3);
	}
	.tier-item .card-foot {
		color: #476782;
	}

	/* 함정은 포켓몬 카드 그림을 쓰므로, 그림 아래 도감 정보 띠가 보이지 않게 위로 맞춤 */
	.tier-normal .art-img,
	.tier-rare .art-img,
	.tier-ultra .art-img {
		top: calc(var(--u) * -17);
	}
</style>
