import type { PlayerId } from '#lib/domain/battle-engine';

const TURN_SECONDS = 60;
/** 한 경기 동안 60초를 넘긴 턴에서 꺼내 쓰는 시간 */
const RESERVE_SECONDS = 120;
const RESPONSE_SECONDS = 15;
/** 이만큼 남으면 숫자로 알린다 */
const WARN_SECONDS = 10;
/** 연속으로 이만큼 시간을 넘기면 진다 */
const MAX_TIMEOUTS = 3;

export interface ClockView {
	/** 테두리에 남길 비율(0~1) */
	ratio: number;
	/** 60초를 넘겨 여유 시간을 쓰는 중이면 남은 여유 시간(초) */
	reserve: number | null;
	/** 거의 다 됐을 때만 남은 시간(초) */
	warning: number | null;
}

/** 유저끼리 싸울 때의 시간제한. 언제 흐를지는 쓰는 쪽에서 정한다 */
export class TurnClock {
	#turnLeft = $state(TURN_SECONDS);
	#reserve = $state<Record<PlayerId, number>>({ p1: RESERVE_SECONDS, p2: RESERVE_SECONDS });
	#responseLeft = $state(RESPONSE_SECONDS);
	#timeouts: Record<PlayerId, number> = { p1: 0, p2: 0 };

	reset() {
		this.startTurn();
		this.#reserve = { p1: RESERVE_SECONDS, p2: RESERVE_SECONDS };
		this.#timeouts = { p1: 0, p2: 0 };
	}

	startTurn() {
		this.#turnLeft = TURN_SECONDS;
	}

	startResponse() {
		this.#responseLeft = RESPONSE_SECONDS;
	}

	/** 시간을 쓰고, 다 됐는지 돌려준다 */
	spendTurn(side: PlayerId, seconds: number): boolean {
		const over = Math.max(0, seconds - this.#turnLeft);
		this.#turnLeft = Math.max(0, this.#turnLeft - seconds);
		if (over > 0) this.#reserve[side] = Math.max(0, this.#reserve[side] - over);
		return this.#turnLeft + this.#reserve[side] <= 0;
	}

	spendResponse(seconds: number): boolean {
		this.#responseLeft = Math.max(0, this.#responseLeft - seconds);
		return this.#responseLeft <= 0;
	}

	endedInTime(side: PlayerId) {
		this.#timeouts[side] = 0;
	}

	/** 시간이 다 되어 턴이 끝날 때마다 세고, 져야 하는지 돌려준다 */
	timedOut(side: PlayerId): boolean {
		this.#timeouts[side] += 1;
		return this.#timeouts[side] >= MAX_TIMEOUTS;
	}

	view(side: PlayerId): ClockView {
		const reserve = this.#reserve[side];
		const inReserve = this.#turnLeft <= 0;
		const left = this.#turnLeft + reserve;
		return {
			ratio: inReserve ? reserve / RESERVE_SECONDS : this.#turnLeft / TURN_SECONDS,
			reserve: inReserve ? Math.ceil(reserve) : null,
			warning: left <= WARN_SECONDS ? Math.ceil(left) : null
		};
	}

	get responseLeft(): number {
		return Math.ceil(this.#responseLeft);
	}
}
