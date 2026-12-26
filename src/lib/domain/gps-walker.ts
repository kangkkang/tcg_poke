/** 위치 신호를 트레이너의 움직임으로 바꾼다. 단위는 미터와 밀리초 */
export type Gait = 'idle' | 'walk' | 'run';

export interface GpsFix {
	/** 기준점에서 동쪽, 남쪽으로 떨어진 거리 */
	x: number;
	z: number;
	accuracy: number;
	/** 기기가 알려 준 속력(m/s). 없으면 null */
	speed: number | null;
	at: number;
}

export const TELEPORT_M = 300;
const MAX_ACCURACY_M = 150;
const RUN_SPEED = 2.3;
/** 이 시간 동안 움직임이 없으면 멈춘 것으로 본다. 멈춰 있으면 새 위치가 오지 않는 기기도 있다 */
const REST_MS = 6000;

export class GpsWalker {
	gait: Gait = 'idle';
	target = { x: 0, z: 0 };
	#anchor: GpsFix | null = null;
	#movedAt = 0;

	/** 자리를 새로 잡아야 하면 'jump', 움직였으면 'move', 무시했으면 null */
	push(fix: GpsFix): 'jump' | 'move' | null {
		const from = this.#anchor;
		if (from && fix.accuracy > MAX_ACCURACY_M) return null;
		const distance = from ? Math.hypot(fix.x - from.x, fix.z - from.z) : Infinity;
		if (!from || distance > TELEPORT_M) {
			this.#anchor = fix;
			this.target = { x: fix.x, z: fix.z };
			this.gait = 'idle';
			return 'jump';
		}
		// 서 있을 때는 오차만큼 흔들리는 신호를 무시하고, 걷는 중에는 작은 이동도 따라간다
		const slack =
			this.gait === 'idle' ? Math.min(30, Math.max(6, fix.accuracy * 0.6)) : Math.max(2, fix.accuracy * 0.15);
		if (distance < slack) {
			this.rest(fix.at);
			return null;
		}
		const speed = fix.speed ?? distance / Math.max(0.5, (fix.at - from.at) / 1000);
		this.gait = speed > RUN_SPEED ? 'run' : 'walk';
		this.#anchor = fix;
		this.#movedAt = fix.at;
		this.target = { x: fix.x, z: fix.z };
		return 'move';
	}

	/** 한동안 움직이지 않았으면 멈춘다 */
	rest(now: number) {
		if (now - this.#movedAt > REST_MS) this.gait = 'idle';
	}
}
