import { GpsWalker } from '#lib/domain/gps-walker';
import { type LonLat, offsetMeters } from '#lib/domain/map-projection';

export type LocationStatus = 'off' | 'finding' | 'on' | 'denied' | 'unavailable';

/** 기준점에서 이만큼 멀어지면 지도의 기준점을 새로 잡는다 */
const REBASE_M = 3000;
/** 화면을 다녀와도 같은 지도를 이어 쓰게 한다. 창을 닫으면 사라진다 */
let lastOrigin: LonLat | null = null;

const CONSENT_KEY = 'poke_holo_use_location';

/** 위치 사용을 켰는지만 기억한다. 위치 자체는 저장하지 않는다 */
function remembered(): boolean {
	try {
		return localStorage.getItem(CONSENT_KEY) === '1';
	} catch {
		return false;
	}
}

function remember(on: boolean) {
	try {
		if (on) localStorage.setItem(CONSENT_KEY, '1');
		else localStorage.removeItem(CONSENT_KEY);
	} catch {
		// 저장할 수 없으면 다음에 다시 누르면 된다
	}
}

interface Events {
	/** 자리를 새로 잡았다. at은 지도의 기준점에서 떨어진 거리(m) */
	onArrive: (origin: LonLat, at: { x: number; z: number }) => void;
	/** 기준점에서 떨어진 거리(m)가 바뀌었다 */
	onMove: (walker: GpsWalker) => void;
}

/** 위치를 찾는 데 이만큼 걸리면 도움말을 권한다 */
const SLOW_MS = 6000;

/**
 * 새 크롬에 있는 위치 버튼. 허용 창을 여러 번 닫아 조용히 막힌 상태에서도 눌러서 풀 수 있다.
 * 브라우저가 직접 그려서 글자와 모양은 바꾸기 어렵다.
 */
export const hasLocationButton =
	typeof window !== 'undefined' && 'HTMLGeolocationElement' in window;

export class HomeLocation {
	status = $state<LocationStatus>('off');
	/** 오래 걸리고 있다. 허용 창을 놓쳤거나 기기의 위치가 꺼져 있을 수 있다 */
	slow = $state(false);
	#events: Events;
	#watch: number | null = null;
	#timer: ReturnType<typeof setInterval> | undefined;
	#slowTimer: ReturnType<typeof setTimeout> | undefined;
	#permission: PermissionStatus | null = null;
	#walker = new GpsWalker();
	#located = false;

	constructor(events: Events) {
		this.#events = events;
	}

	/** 전에 켰고 브라우저도 허용한 상태일 때만 묻지 않고 시작한다 */
	async resume() {
		const permission = await this.#watchPermission();
		if (remembered() && permission?.state === 'granted') this.start();
	}

	/** 브라우저 설정에서 허용으로 바꾸면 다시 누르지 않아도 시작한다 */
	async #watchPermission(): Promise<PermissionStatus | null> {
		if (this.#permission) return this.#permission;
		try {
			const permission = await navigator.permissions.query({ name: 'geolocation' });
			this.#permission = permission;
			permission.onchange = () => {
				if (permission.state === 'granted' && this.status !== 'on' && this.status !== 'off') {
					this.#clear();
					this.start();
				}
			};
			return permission;
		} catch {
			// 허용 상태를 알려 주지 않는 브라우저에서는 버튼을 눌러 켠다
			return null;
		}
	}

	start() {
		if (this.#watch !== null) return;
		if (!navigator.geolocation) {
			this.status = 'unavailable';
			return;
		}
		this.status = 'finding';
		this.#located = false;
		this.#walker = new GpsWalker();
		void this.#watchPermission();
		this.#listen(true);
		// GPS를 기다리는 동안 와이파이 등으로 어림한 위치를 먼저 쓴다
		navigator.geolocation.getCurrentPosition(
			(position) => {
				if (this.#watch !== null && !this.#located) this.#found(position);
			},
			() => {},
			{ enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 }
		);
		this.#slowTimer = setTimeout(() => (this.slow = this.status === 'finding'), SLOW_MS);
		// 멈춰 있으면 새 위치가 오지 않으므로 따로 확인한다
		this.#timer = setInterval(() => {
			const before = this.#walker.gait;
			this.#walker.rest(Date.now());
			if (this.#located && before !== this.#walker.gait) this.#events.onMove(this.#walker);
		}, 1000);
	}

	#listen(precise: boolean) {
		if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
		this.#watch = navigator.geolocation.watchPosition(
			this.#found,
			(error) => {
				// GPS가 없거나 실내라 찾지 못하면 어림한 위치로 다시 찾는다
				if (precise && !this.#located && error.code !== error.PERMISSION_DENIED) this.#listen(false);
				else this.#failed(error);
			},
			{ enableHighAccuracy: precise, maximumAge: precise ? 5000 : 60_000, timeout: 12_000 }
		);
	}

	#clear() {
		if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
		this.#watch = null;
		this.slow = false;
		clearInterval(this.#timer);
		clearTimeout(this.#slowTimer);
	}

	/** 화면을 떠나거나 가려질 때 멈춘다. 켜 둔 것은 기억한다 */
	pause() {
		if (this.#watch === null) return;
		this.#clear();
		this.status = 'off';
	}

	/** 메인화면을 떠난다 */
	dispose() {
		this.pause();
		if (this.#permission) this.#permission.onchange = null;
	}

	turnOff() {
		remember(false);
		this.#clear();
		this.status = 'off';
	}

	#found = ({ coords }: GeolocationPosition) => {
		const here: LonLat = { lon: coords.longitude, lat: coords.latitude };
		lastOrigin ??= here;
		let { x, z } = offsetMeters(lastOrigin, here);
		if (Math.hypot(x, z) > REBASE_M) {
			lastOrigin = here;
			this.#walker = new GpsWalker();
			x = z = 0;
		}
		const change = this.#walker.push({
			x,
			z,
			accuracy: coords.accuracy,
			speed: coords.speed,
			// 기기마다 위치 시각의 기준이 달라 받은 시각을 쓴다
			at: Date.now()
		});
		if (!this.#located) {
			this.#located = true;
			this.status = 'on';
			this.slow = false;
			remember(true);
		}
		if (change === 'jump') this.#events.onArrive(lastOrigin, { x, z });
		else if (change === 'move') this.#events.onMove(this.#walker);
	};

	#failed = (error: GeolocationPositionError) => {
		// 이미 찾은 뒤의 일시적인 끊김은 그대로 기다린다
		if (this.#located && error.code !== error.PERMISSION_DENIED) return;
		const denied = error.code === error.PERMISSION_DENIED;
		this.#clear();
		if (denied) remember(false);
		this.status = denied ? 'denied' : 'unavailable';
	};
}
