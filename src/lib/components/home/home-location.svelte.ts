import { GpsWalker } from '#lib/domain/gps-walker';
import { type LonLat, offsetMeters } from '#lib/domain/map-projection';

export type LocationStatus = 'off' | 'finding' | 'on' | 'denied' | 'unavailable';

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
	/** 자리를 새로 잡았다. 이곳이 지도의 기준점이 된다 */
	onArrive: (origin: LonLat) => void;
	/** 기준점에서 떨어진 거리(m)가 바뀌었다 */
	onMove: (walker: GpsWalker) => void;
}

export class HomeLocation {
	status = $state<LocationStatus>('off');
	#events: Events;
	#watch: number | null = null;
	#timer: ReturnType<typeof setInterval> | undefined;
	#walker = new GpsWalker();
	#origin: LonLat | null = null;

	constructor(events: Events) {
		this.#events = events;
	}

	/** 전에 켰고 브라우저도 허용한 상태일 때만 묻지 않고 시작한다 */
	async resume() {
		if (!remembered() || !navigator.permissions) return;
		try {
			const { state } = await navigator.permissions.query({ name: 'geolocation' });
			if (state === 'granted') this.start();
		} catch {
			// 허용 상태를 알려 주지 않는 브라우저에서는 버튼을 눌러 켠다
		}
	}

	start() {
		if (this.#watch !== null) return;
		if (!navigator.geolocation) {
			this.status = 'unavailable';
			return;
		}
		this.status = 'finding';
		this.#origin = null;
		this.#walker = new GpsWalker();
		this.#watch = navigator.geolocation.watchPosition(this.#found, this.#failed, {
			enableHighAccuracy: true,
			maximumAge: 5000,
			timeout: 20_000
		});
		// 멈춰 있으면 새 위치가 오지 않으므로 따로 확인한다
		this.#timer = setInterval(() => {
			const before = this.#walker.gait;
			this.#walker.rest(Date.now());
			if (this.#origin && before !== this.#walker.gait) this.#events.onMove(this.#walker);
		}, 1000);
	}

	#clear() {
		if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
		this.#watch = null;
		clearInterval(this.#timer);
	}

	/** 화면을 떠나거나 가려질 때 멈춘다. 켜 둔 것은 기억한다 */
	pause() {
		if (this.#watch === null) return;
		this.#clear();
		this.status = 'off';
	}

	turnOff() {
		remember(false);
		this.#clear();
		this.status = 'off';
	}

	#found = ({ coords }: GeolocationPosition) => {
		const here: LonLat = { lon: coords.longitude, lat: coords.latitude };
		const { x, z } = this.#origin ? offsetMeters(this.#origin, here) : { x: 0, z: 0 };
		const change = this.#walker.push({
			x,
			z,
			accuracy: coords.accuracy,
			speed: coords.speed,
			// 기기마다 위치 시각의 기준이 달라 받은 시각을 쓴다
			at: Date.now()
		});
		this.status = 'on';
		remember(true);
		if (change === 'jump') {
			this.#origin = here;
			this.#walker = new GpsWalker();
			this.#walker.push({ x: 0, z: 0, accuracy: coords.accuracy, speed: null, at: Date.now() });
			this.#events.onArrive(here);
		} else if (change === 'move') {
			this.#events.onMove(this.#walker);
		}
	};

	#failed = (error: GeolocationPositionError) => {
		// 이미 찾은 뒤의 일시적인 끊김은 그대로 기다린다
		if (this.#origin && error.code !== error.PERMISSION_DENIED) return;
		const denied = error.code === error.PERMISSION_DENIED;
		this.#clear();
		if (denied) remember(false);
		this.status = denied ? 'denied' : 'unavailable';
	};
}
