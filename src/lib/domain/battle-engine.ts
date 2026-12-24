/** 배틀 공용 타입과 규칙. 실제 진행은 tactical-battle-engine.ts와 tactical-combat.ts가 맡는다 */
import type { TcgCard } from './types';

export type PlayerId = 'p1' | 'p2';

export interface BattleLogItem {
	id: string;
	turn: number;
	actor: PlayerId | 'system';
	text: string;
	highlight?: 'attack' | 'ko' | 'trainer' | 'rule';
}

export function isBasicPokemon(card: TcgCard): boolean {
	return (
		card.supertype === 'Pokémon' &&
		(card.subtypes.includes('기본') || card.subtypes.includes('Basic') || !card.evolvesFrom)
	);
}

export function canPayAttackCost(attached: string[], cost: string[]): boolean {
	const pool = [...attached];
	const specific = cost.filter((c) => c !== 'Colorless');
	const colorlessCount = cost.length - specific.length;

	for (const req of specific) {
		const idx = pool.indexOf(req);
		if (idx === -1) return false;
		pool.splice(idx, 1);
	}
	return pool.length >= colorlessCount;
}
