import { json } from '@sveltejs/kit';
import {
	normalizeApiCard,
	type PokeHoloCuratedMeta,
	type RawTcgApiCard
} from '#lib/domain/holo-mapper';
import type { TcgCard } from '#lib/domain/types';

const POKE_HOLO_JSON = 'https://poke-holo.simey.me/data/cards.json';
const TCG_DATA_CDN = 'https://cdn.jsdelivr.net/gh/PokemonTCG/pokemon-tcg-data@master';

interface RawPokeHoloEntry {
	id: string;
	set: string;
	name: string;
	supertype: string;
	subtypes?: string[];
	types?: string[];
	number: string;
	rarity: string;
	images: {
		small: string;
		large: string;
		foil?: string;
		mask?: string;
	};
}

let cachedResponse: { rawMeta: PokeHoloCuratedMeta[]; cards: TcgCard[] } | null = null;

export async function GET() {
	if (cachedResponse) {
		return json(cachedResponse);
	}

	const res = await fetch(POKE_HOLO_JSON);
	if (!res.ok) {
		return json({ rawMeta: [], cards: [] }, { status: 502 });
	}

	const holoEntries: RawPokeHoloEntry[] = await res.json();

	// Collect unique set IDs referenced by poke-holo to enrich with full 60-card battle stats
	const uniqueSets = [...new Set(holoEntries.map((e) => e.set))];
	const setCardLookup = new Map<string, RawTcgApiCard>();

	await Promise.all(
		uniqueSets.map(async (setId) => {
			try {
				const r = await fetch(`${TCG_DATA_CDN}/cards/en/${setId}.json`);
				if (!r.ok) return;
				const list: RawTcgApiCard[] = await r.json();
				for (const item of list) {
					setCardLookup.set(item.id, item);
				}
			} catch {
				// Ignore individual set fetch error; fallback to entry fields
			}
		})
	);

	const rawMeta: PokeHoloCuratedMeta[] = [];
	const cards: TcgCard[] = [];

	for (const entry of holoEntries) {
		const meta: PokeHoloCuratedMeta = {
			id: entry.id,
			set: entry.set,
			rarity: entry.rarity,
			foil: entry.images.foil,
			mask: entry.images.mask
		};
		rawMeta.push(meta);

		const enrichedRaw: RawTcgApiCard = setCardLookup.get(entry.id) ?? {
			id: entry.id,
			name: entry.name,
			supertype: entry.supertype,
			subtypes: entry.subtypes,
			types: entry.types,
			number: entry.number,
			rarity: entry.rarity,
			images: {
				small: entry.images.small,
				large: entry.images.large
			}
		};

		cards.push(
			normalizeApiCard(enrichedRaw, entry.set, `Poké-Holo Showcase (${entry.set.toUpperCase()})`, {
				curatedOverride: meta
			})
		);
	}

	cachedResponse = { rawMeta, cards };
	return json(cachedResponse);
}
