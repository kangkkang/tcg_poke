<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { untrack } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';
	import PokemonCardArtwork from './PokemonCardArtwork.svelte';
	import TrapCardArtwork from './TrapCardArtwork.svelte';

	interface Props {
		card: TcgCard;
		/** 3-tier LOD: showcase (full 3D + idle shimmer), hand (interactive hover), board (lightweight) */
		lod?: 'showcase' | 'hand' | 'board';
		faceDown?: boolean;
		/** Hide rarity back-glow when face-down on battle board so opponent cannot deduce trap/monster tier */
		concealBackAura?: boolean;
		idleShimmer?: boolean;
		eagerImage?: boolean;
		backImage?: string;
		onclick?: (card: TcgCard) => void;
		onlongpress?: (card: TcgCard) => void;
	}

	let {
		card,
		lod = 'hand',
		faceDown = false,
		concealBackAura = false,
		idleShimmer = false,
		eagerImage = false,
		backImage = OFFICIAL_CARD_BACK_URL,
		onclick,
		onlongpress
	}: Props = $props();

	const isPokemonArtwork = $derived(card.supertype === 'Pokémon');
	const isTrapArtwork = $derived(
		!isPokemonArtwork &&
			(card.supertype === 'Trainer' ||
				(card as Partial<TacticalCard>).tactical?.kind === 'trap' ||
				(card as Partial<TacticalCard>).tactical?.kind === 'field')
	);

	let cardEl = $state<HTMLElement | null>(null);
	let interacting = $state(false);
	let maskVerified = $state(false);
	let imgLoaded = $state(false);
	let useFallbackSmall = $state(false);
	let longPressTimer: ReturnType<typeof setTimeout> | null = null;
	let longPressTriggered = false;
	let pressStartPos = { x: 0, y: 0 };

	/**
	 * 그림을 언제 부를지는 카드 상자의 위치로 직접 판단한다.
	 * 브라우저의 loading="lazy"는 그림이 잘리거나 3D로 겹친 상자 안에 있으면
	 * 휴대폰에서 "화면 밖"으로 보고 끝내 부르지 않는 경우가 있다.
	 */
	let nearViewport = $state(false);
	const showImage = $derived(eagerImage || lod !== 'hand' || nearViewport);
	$effect(() => {
		if (showImage || !cardEl) return;
		if (!('IntersectionObserver' in window)) {
			nearViewport = true;
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) nearViewport = true;
			},
			{ rootMargin: '900px 300px' }
		);
		observer.observe(cardEl);
		return () => observer.disconnect();
	});

	const springRotate = new Spring({ x: 0, y: 0 }, { stiffness: 0.082, damping: 0.28 });
	const springGlare = new Spring({ x: 50, y: 50, o: 0 }, { stiffness: 0.082, damping: 0.28 });
	const springBackground = new Spring({ x: 50, y: 50 }, { stiffness: 0.082, damping: 0.28 });
	const springFlip = new Spring(untrack(() => (faceDown ? 180 : 0)), {
		stiffness: 0.078,
		damping: 0.34
	});
	const showingBack = $derived(springFlip.current >= 90);
	// 상대에게 숨긴 뒷면 카드: 이름, 속성, 등급, 앞면 도안을 HTML에 전혀 남기지 않는다
	const concealed = $derived(faceDown && concealBackAura);

	$effect(() => {
		const _id = card.id;
		if (_id) {
			useFallbackSmall = false;
			imgLoaded = false;
		}
	});

	$effect(() => {
		springFlip.set(faceDown ? 180 : 0);
	});

	// Verify dedicated foil/mask assets asynchronously so missing masks never hide the holo layer
	$effect(() => {
		const maskUrl = card.holo.maskUrl;
		const foilUrl = card.holo.foilUrl;
		maskVerified = false;
		if (concealed || !maskUrl || !foilUrl || lod === 'board') return;

		let cancelled = false;
		const probeMask = new Image();
		const probeFoil = new Image();
		let loadedCount = 0;

		const checkDone = () => {
			loadedCount += 1;
			if (!cancelled && loadedCount === 2) {
				maskVerified = true;
			}
		};

		probeMask.onload = checkDone;
		probeFoil.onload = checkDone;
		probeMask.src = maskUrl;
		probeFoil.src = foilUrl;

		return () => {
			cancelled = true;
		};
	});

	// Subtle showcase idle shimmer when not actively hovered
	$effect(() => {
		if (!idleShimmer || interacting || faceDown) return;
		let frame: number;
		const start = performance.now();
		const tier = card.holo.tier;
		const idleOpacity =
			tier <= 1 ? 0.36 : tier === 2 ? 0.44 : tier === 3 ? 0.68 : tier === 4 ? 0.74 : 0.8;

		const loop = (now: number) => {
			const t = (now - start) / 1000;
			const px = 50 + Math.cos(t * 1.35) * 32;
			const py = 50 + Math.sin(t * 1.05) * 28;
			springGlare.set({ x: px, y: py, o: idleOpacity });
			springBackground.set({
				x: 34 + Math.cos(t * 1.35) * 18,
				y: 32 + Math.sin(t * 1.05) * 18
			});
			springRotate.set({
				x: Math.cos(t * 1.35) * 9,
				y: Math.sin(t * 1.05) * -7.5
			});
			frame = requestAnimationFrame(loop);
		};

		frame = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(frame);
	});

	function clamp(val: number, min = 0, max = 100): number {
		return Math.min(Math.max(val, min), max);
	}

	function adjust(val: number, fromMin: number, fromMax: number, toMin: number, toMax: number) {
		return toMin + ((toMax - toMin) * (val - fromMin)) / (fromMax - fromMin);
	}

	function clearLongPress() {
		if (longPressTimer) {
			clearTimeout(longPressTimer);
			longPressTimer = null;
		}
	}

	function handlePointerDown(e: PointerEvent) {
		if (!onlongpress || e.button === 2) return;
		longPressTriggered = false;
		pressStartPos = { x: e.clientX, y: e.clientY };
		clearLongPress();
		longPressTimer = setTimeout(() => {
			longPressTriggered = true;
			onlongpress(card);
		}, 380);
	}

	function handlePointerMove(e: PointerEvent) {
		if (longPressTimer) {
			const moved = Math.hypot(e.clientX - pressStartPos.x, e.clientY - pressStartPos.y);
			if (moved > 12) clearLongPress();
		}
		if (!cardEl) return;
		const rect = cardEl.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return;

		interacting = true;
		const absX = e.clientX - rect.left;
		const absY = e.clientY - rect.top;
		const pctX = clamp((100 / rect.width) * absX);
		const pctY = clamp((100 / rect.height) * absY);

		const centerX = pctX - 50;
		const centerY = pctY - 50;
		const tier = card.holo.tier;
		const tiltFactor = faceDown ? 5.2 : lod === 'showcase' ? 2.8 : lod === 'hand' ? 3.3 : 3.7;
		const tierBaseOpacity =
			tier <= 1 ? 0.56 : tier === 2 ? 0.64 : tier === 3 ? 0.82 : tier === 4 ? 0.88 : 0.92;
		const lodScale = lod === 'showcase' ? 1.04 : lod === 'hand' ? 1 : 0.94;
		const maxHoloOpacity = faceDown ? 0.68 : clamp(tierBaseOpacity * lodScale, 0, 0.96);

		springBackground.set({
			x: adjust(pctX, 0, 100, 26, 74),
			y: adjust(pctY, 0, 100, 24, 76)
		});
		springRotate.set({
			x: -(centerX / tiltFactor),
			y: centerY / tiltFactor
		});
		springGlare.set({
			x: pctX,
			y: pctY,
			o: maxHoloOpacity
		});
	}

	function handlePointerUp(e: PointerEvent) {
		clearLongPress();
		if (e.pointerType === 'touch') {
			handlePointerLeave();
		}
	}

	function handlePointerLeave() {
		clearLongPress();
		interacting = false;
		springRotate.set({ x: 0, y: 0 });
		springGlare.set({ x: 50, y: 50, o: 0 });
		springBackground.set({ x: 50, y: 50 });
	}

	function handleClick(e: MouseEvent) {
		clearLongPress();
		if (longPressTriggered) {
			longPressTriggered = false;
			e.preventDefault();
			e.stopPropagation();
			return;
		}
		onclick?.(card);
	}

	function handleContextMenu(e: MouseEvent) {
		if (!onlongpress) return;
		e.preventDefault();
		e.stopPropagation();
		clearLongPress();
		onlongpress(card);
	}

	const primaryType = $derived((card.types[0] || 'colorless').toLowerCase());
	const pointerFromCenter = $derived(
		clamp(
			Math.hypot(springGlare.current.y - 50, springGlare.current.x - 50) / 50,
			0,
			1
		)
	);
	const pointerAngle = $derived(
		(Math.atan2(springGlare.current.y - 50, springGlare.current.x - 50) * 180) / Math.PI + 90
	);

	const dynamicStyles = $derived.by(() => {
		const parts = [
			`--pointer-x: ${springGlare.current.x.toFixed(2)}%`,
			`--pointer-y: ${springGlare.current.y.toFixed(2)}%`,
			`--pointer-from-center: ${pointerFromCenter.toFixed(3)}`,
			`--pointer-from-top: ${(springGlare.current.y / 100).toFixed(3)}`,
			`--pointer-from-left: ${(springGlare.current.x / 100).toFixed(3)}`,
			`--pointer-angle: ${pointerAngle.toFixed(1)}deg`,
			`--rotate-x: ${springRotate.current.x.toFixed(2)}deg`,
			`--rotate-y: ${springRotate.current.y.toFixed(2)}deg`,
			`--flip-deg: ${springFlip.current.toFixed(2)}deg`,
			`--card-scale: ${interacting && lod === 'hand' ? 1.045 : 1}`
		];
		// 배틀판 대기 상태에서는 인라인 값을 넣지 않아 holo-cards.css의 .lod-board 기본 광택(0.16)이 적용되게 함
		if (lod !== 'board' || interacting) {
			parts.push(`--card-opacity: ${springGlare.current.o.toFixed(3)}`);
			parts.push(`--background-x: ${springBackground.current.x.toFixed(2)}%`);
			parts.push(`--background-y: ${springBackground.current.y.toFixed(2)}%`);
		}
		if (maskVerified && card.holo.foilUrl && card.holo.maskUrl) {
			parts.push(`--foil: url('${card.holo.foilUrl}')`);
			parts.push(`--mask: url('${card.holo.maskUrl}')`);
		}
		return parts.join('; ');
	});

	const imgSrc = $derived(
		cardImageUrl(
			useFallbackSmall
				? card.images.small || card.images.large
				: card.images.large || card.images.small
		)
	);
</script>

<div
	bind:this={cardEl}
	class="holo-card lod-{lod}"
	class:interacting
	class:masked={maskVerified}
	class:face-down={faceDown}
	data-id={concealed ? undefined : card.id}
	data-type={concealed ? undefined : primaryType}
	data-rarity={concealed ? undefined : card.holo.dataRarity}
	data-subtypes={concealed ? undefined : card.holo.dataSubtypes}
	data-supertype={concealed ? undefined : card.holo.dataSupertype}
	data-gallery={!concealed && card.holo.isGallery ? 'true' : 'false'}
	data-tier={concealed ? 1 : card.holo.tier}
	style={dynamicStyles}
>
	<div class="card__translater">
		<button
			type="button"
			class="card__rotator"
			aria-label={concealed ? '세트된 뒷면 카드' : `${card.name} (${card.rarity})`}
			onpointerdown={handlePointerDown}
			onpointerup={handlePointerUp}
			onpointercancel={handlePointerLeave}
			onpointermove={handlePointerMove}
			onpointerleave={handlePointerLeave}
			oncontextmenu={handleContextMenu}
			onclick={handleClick}
		>
			<div class="card__back" class:face-hidden={!showingBack}>
				<img
					src={backImage}
					alt="Pokémon Card Back"
					draggable="false"
					decoding="async"
				/>
				<div class="card__back-glare"></div>
			</div>
			{#if !concealed}
			<div class="card__front" class:face-hidden={showingBack}>
				{#if isPokemonArtwork}
					<PokemonCardArtwork {card} deferImage={!showImage} />
				{:else if isTrapArtwork}
					<TrapCardArtwork {card} deferImage={!showImage} />
				{:else}
					<img
						class:loaded={imgLoaded}
						src={showImage ? imgSrc : undefined}
						alt={card.name}
						draggable="false"
						decoding="async"
						onload={() => (imgLoaded = true)}
						onerror={() => {
							if (!useFallbackSmall && card.images.small && cardImageUrl(card.images.small) !== imgSrc) {
								useFallbackSmall = true;
							}
						}}
					/>
				{/if}
				<div class="card__shine"></div>
				<div class="card__sparkle"></div>
				<div class="card__glare"></div>
				<div class="card__bevel"></div>
			</div>
			{/if}
		</button>
	</div>
</div>
