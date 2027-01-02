import type * as maplibre from 'maplibre-gl';
import {
	CAMPUS_DEFAULT_CAMERA,
	CAMPUS_MAX_BOUNDS,
	DEFAULT_TERRAIN_EXAGGERATION,
	TERRAIN_ENABLED
} from '#lib/constants/map/terrain.js';
import { THREE_D_PITCH } from '#lib/constants/map/dimension.js';
import { dismissEphemeralOverlays } from '../../../utils/overlay-stack.js';
import { deactivateMapModesExcept } from '../../map/map-modes.js';
import type { TerrainStatus } from '../../store-types.js';
import type { WALK_LIMITS } from '#lib/constants/travel-modes.js';
import { MediaQuery } from 'svelte/reactivity';
import { untrack } from 'svelte';
import { PHONE_SHEET_MEDIA } from '#lib/utils/bottom-sheet-snap.js';
import type SheetStore from '../ui/SheetStore.svelte.js';

type MarkerFilter = 'events' | 'buildings' | 'orgs' | 'places' | 'all';

type FlyToParams = Parameters<Exclude<maplibre.MapLibreMap['flyTo'], 'undefined'>>;
type FlyToOptions = FlyToParams[0];
type InitialMapOptions = Pick<
	maplibre.MapOptions,
	'center' | 'zoom' | 'pitch' | 'bounds' | 'bearing'
>;

export class MapStore {
	/** Map left above a sheet, at least: enough for a pin to stand in. */
	private static MIN_STRIP = 96;
	/** Close enough to see where a chosen place stands. */
	private static PLACE_ZOOM = 16.2;
	private mapInstance: maplibre.MapLibreMap | undefined = $state.raw();
	private phone: MediaQuery;
	/** The place the camera is on its way to. */
	private flight: { center: FlyToOptions['center']; zoom: number } | null = null;
	// Emphasize buildings hosting the user's planner classes; dim other pins.
	// highlightMyBuildings: boolean = $state(false);
	/** Org/place pins are also zoom-gated in Map.svelte. The legend reads this
	 * so its toggles cannot claim "Shown" while the gate is hiding them. */
	options: InitialMapOptions = $state({
		maxBounds: CAMPUS_MAX_BOUNDS,
		center: CAMPUS_DEFAULT_CAMERA.center,
		zoom: CAMPUS_DEFAULT_CAMERA.zoom,
		pitch: CAMPUS_DEFAULT_CAMERA.pitch,
		bearing: CAMPUS_DEFAULT_CAMERA.bearing,
		minZoom: 13
	});
	poiPinsZoomVisible: boolean = $state(true);
	zoomLevel: number = $state(0);
	pickingPin = $state(false);
	draftPin: { lat: number; lon: number } | null = $state(null);
	// private viewFilter = $state<MarkerFilter>("all");

	constructor(private sheet: Pick<SheetStore, 'top'> = { top: 0 }) {
		this.phone = new MediaQuery(PHONE_SHEET_MEDIA);
	}

	public getRawInstance = () => this.mapInstance;
	public setRawInstance = (v: maplibre.MapLibreMap | undefined) => {
		this.mapInstance = v;
		// Once it has settled in its box: a resize stops a move under way.
		v?.once('load', () => {
			if (this.flight) this.centerMarker(this.flight.center, this.flight.zoom);
		});
	};

	public startPickingPin() {
		this.pickingPin = true;
		return () => {
			this.pickingPin = false;
			this.draftPin = null;
		};
	}

	public pickPin({ lat, lng }: { lat: number; lng: number }) {
		if (this.pickingPin) this.draftPin = { lat, lon: lng };
	}

	public setZoomLevel(zoomLevel: number) {
		this.zoomLevel = zoomLevel;
	}

	public init(newOptions: InitialMapOptions) {
		this.options = { ...this.options, ...newOptions };
	}

	public flyTo(...flyToParams: FlyToParams) {
		if (!this.mapInstance) return;
		this.mapInstance.flyTo(...flyToParams);
	}

	public centerMarker(center: FlyToOptions['center'], zoom?: FlyToOptions['zoom']) {
		if (!this.mapInstance) {
			// A link to a place: the map goes there once it is up.
			this.flight = { center, zoom: zoom ?? MapStore.PLACE_ZOOM };
			return;
		}
		const flight = {
			center,
			zoom: zoom ?? Math.max(this.mapInstance.getZoom(), MapStore.PLACE_ZOOM)
		};
		this.flight = flight;
		this.mapInstance.flyTo({ ...flight, duration: 1000, padding: this.calculatePadding() });
		void this.mapInstance.once('idle', () => {
			if (this.flight === flight) this.flight = null;
		});
	}

	public fitBounds(
		bounds: maplibre.LngLatBoundsLike,
		options: { maxZoom?: number; top?: number } = {}
	) {
		if (!this.mapInstance) return;
		const gap = 48;
		const { top = 64, ...rest } = options;
		const covered = this.calculatePadding();
		// fitBounds adds its padding to what the camera already keeps clear.
		this.mapInstance.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
		this.mapInstance.fitBounds(bounds, {
			duration: 1000,
			...rest,
			padding: {
				top: (this.phone.current ? top : 64) + gap,
				right: gap,
				bottom: covered.bottom + gap,
				left: covered.left + gap
			}
		});
	}

	/** Fits an area in what a tool's own panel leaves of the map. */
	public fitBeside(bounds: maplibre.LngLatBoundsLike) {
		const map = this.mapInstance;
		if (!map) return;
		requestAnimationFrame(() => {
			const frame = map.getContainer().getBoundingClientRect();
			const panel = document.querySelector('#map-tools-panel')?.getBoundingClientRect();
			const phone = window.innerWidth < 768;
			const gap = 16;
			map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
			map.fitBounds(bounds, {
				duration: 900,
				maxZoom: 17,
				padding: {
					top: 64,
					right: gap,
					bottom: gap + (phone && panel ? Math.max(0, frame.bottom - panel.top) : 0),
					left: gap + (!phone && panel ? panel.right : 0)
				}
			});
		});
	}

	/** The middle of the part of the map nothing covers, in its pixels. */
	public freeCenter(): [number, number] {
		if (!this.mapInstance) return [0, 0];
		const covered = this.calculatePadding();
		const { clientWidth, clientHeight } = this.mapInstance.getContainer();
		return [(covered.left + clientWidth) / 2, (clientHeight - covered.bottom) / 2];
	}

	/** Whether a [lng, lat] point stands in the part of the map nothing covers. */
	public inView(point: [number, number]): boolean {
		if (!this.mapInstance) return true;
		const covered = this.calculatePadding();
		const { clientWidth, clientHeight } = this.mapInstance.getContainer();
		const { x, y } = this.mapInstance.project(point);
		// Half a pin may stick out and still be seen.
		const slack = 24;
		return (
			x > covered.left - slack &&
			x < clientWidth + slack &&
			y > 64 - slack &&
			y < clientHeight - covered.bottom + slack
		);
	}

	/** The sheet has settled somewhere else: keep the same spot in view. */
	public repad() {
		// A new move ends the one under way, so on the way to a place, say where.
		if (this.flight) this.centerMarker(this.flight.center, this.flight.zoom);
		else this.mapInstance?.easeTo({ padding: this.calculatePadding(), duration: 300 });
	}

	public clearPadding() {
		this.mapInstance?.easeTo({ padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: 300 });
	}

	private calculatePadding() {
		if (this.phone.current) {
			// Untracked: whoever asks must not fly again when the sheet moves.
			const top = untrack(() => this.sheet.top);
			const covered = top > 0 ? window.innerHeight - top : window.innerHeight * 0.45;
			const room = window.innerHeight - MapStore.MIN_STRIP;
			return { top: 0, right: 0, bottom: Math.round(Math.min(covered, room)), left: 0 };
		}
		const card = window.innerWidth < 1024 ? 340 + 32 : 400 + 48;
		return { top: 0, right: 0, bottom: 0, left: Math.min(card, window.innerWidth * 0.52) };
	}

	public isMapReady(): boolean {
		return typeof this.mapInstance !== 'undefined';
	}

	public isPoiPinsZoomVisible() {
		return this.poiPinsZoomVisible;
	}

	/** Tilt the map to see buildings in 3D, or lay it flat. Its turn is kept. */
	public setTilted(tilted: boolean) {
		this.mapInstance?.easeTo({ pitch: tilted ? THREE_D_PITCH : 0, duration: 400 });
	}

	public resetNorth() {
		if (!this.mapInstance) return;
		this.mapInstance.easeTo({ bearing: CAMPUS_DEFAULT_CAMERA.bearing, duration: 400 });
	}

	withinZoom(zoomLevel: number): boolean {
		return zoomLevel <= this.zoomLevel;
	}
}

/** What the one floating panel by the Layers button shows. */
export type MapPanelPage =
	| 'layers'
	| 'pins'
	| 'tools'
	| 'camera'
	| 'classes'
	| 'more'
	| 'walking'
	| 'measure'
	| 'hotlines'
	| 'contribute'
	| 'fix'
	| 'photo-of'
	| 'suggest'
	| 'suggestions'
	| 'group';

/** Places one pin speaks for, listed when zooming in can't separate them. */
export type PinGroup = {
	places: { id: number; label: string; kind: string; icon: string; open: () => void }[];
	tone: string;
	at: { lat: number; lng: number };
	/** Where its pin stands on screen. */
	screen: { x: number; y: number };
};

export class MapToolsStore {
	group: PinGroup | null = $state.raw(null);
	open = $state(false);
	page: MapPanelPage = $state('layers');
	groupOpen = $derived(this.open && this.page === 'group');

	show = (page: MapPanelPage) => {
		dismissEphemeralOverlays();
		this.page = page;
		this.open = true;
	};

	toggle = (page: MapPanelPage = 'layers') => {
		if (this.open && this.page === page) this.open = false;
		else this.show(page);
	};

	close = () => {
		this.open = false;
	};
}

export class TerrainStore {
	enabled: boolean = $state(false);
	menuOpen: boolean = $state(false);
	exaggeration: number = $state(DEFAULT_TERRAIN_EXAGGERATION);
	status: TerrainStatus = $state('idle');
	message: string | null = $state(null);
	resetNonce: number = $state(0);

	toggleMenu = () => {
		this.menuOpen = !this.menuOpen;
	};

	closeMenu = () => {
		this.menuOpen = false;
	};

	enable = () => {
		// Single gate for every enable path (toggle, controls, restored state):
		// campuses without terrain data (campusTerrain.enabled = false) stay flat.
		if (!TERRAIN_ENABLED) return;
		this.enabled = true;
		this.status = 'loading';
		this.message = null;
		deactivateMapModesExcept('terrain');
	};

	disable = () => {
		this.enabled = false;
		this.status = 'idle';
		this.message = null;
	};

	toggle = () => {
		if (this.enabled) this.disable();
		else this.enable();
	};

	setExaggeration = (value: number) => {
		this.exaggeration = value;
	};

	markLoading = () => {
		if (!this.enabled) return;
		this.status = 'loading';
		this.message = null;
	};

	markActive = () => {
		if (!this.enabled) return;
		this.status = 'active';
		this.message = null;
	};

	markUnavailable = (message: string) => {
		this.enabled = false;
		this.status = 'unavailable';
		this.message = message;
	};

	requestReset = () => {
		this.resetNonce += 1;
	};
}

/**
 * Travel-time isochrone tool (#847): tap the map, every path segment colors
 * by walking minutes from that point. Owns map clicks, so it registers as an
 * exclusive map mode. Engine work happens in Map.svelte; this holds UI state.
 */
type ToolPoint = { lat: number; lng: number; label: string };

/** A building or dorm within reach of the walking-time start. */
export type ReachedPlace = {
	kind: 'building' | 'dorm';
	name: string;
	lat: number;
	lng: number;
	minutes: number;
};

export class TravelTimeStore {
	active: boolean = $state(false);
	origin: ToolPoint | null = $state(null);
	/** Waiting for a place to start from: the next tap on the map is it. */
	choosing: boolean = $state(false);
	limit: (typeof WALK_LIMITS)[number] = $state(10);
	/** "outside": the start is too far from any path we know. */
	status: 'idle' | 'loading' | 'ready' | 'error' | 'outside' = $state('idle');
	reached: ReachedPlace[] = $state([]);
	/** Bumped to load again after a failure. */
	attempt: number = $state(0);

	enable = () => {
		this.active = true;
		this.choosing = this.origin === null;
		deactivateMapModesExcept('travel-time');
		dismissEphemeralOverlays();
	};

	disable = () => {
		this.active = false;
		this.origin = null;
		this.choosing = false;
		this.reached = [];
		this.status = 'idle';
	};

	setOrigin = (lat: number, lng: number, label = 'Dropped pin') => {
		this.origin = { lat, lng, label };
		this.choosing = false;
	};
}

export type MeasureLeg = { seconds: number; meters: number } | null;
export type MeasureSummaries = {
	walk: MeasureLeg[];
	cycle: MeasureLeg[];
	drive: MeasureLeg[];
};

const emptySummaries = (): MeasureSummaries => ({
	walk: [],
	cycle: [],
	drive: []
});

/**
 * Measure-route tool (#848): each tap adds a point, legs follow the shortest
 * paths on the walk graph, and the panel shows walk, cycle and car times.
 * Engine work happens in Map.svelte; this holds the points and their legs.
 */
export class MeasureRouteStore {
	active: boolean = $state(false);
	waypoints: ToolPoint[] = $state([]);
	mode: 'walk' | 'cycle' | 'drive' = $state('walk');
	summaries: MeasureSummaries = $state(emptySummaries());
	loadFailed: boolean = $state(false);
	/** The point open for changes. */
	selected: number | null = $state(null);
	/** The next tap moves that point instead of adding one. */
	moving: boolean = $state(false);
	/** The last point is too far from any path we know. */
	outside: boolean = $state(false);

	enable = () => {
		this.active = true;
		deactivateMapModesExcept('measure');
		dismissEphemeralOverlays();
	};

	disable = () => {
		this.active = false;
		this.clear();
	};

	/** A tap: a new point, or the new place of the one being moved. */
	addWaypoint = (lat: number, lng: number, label = '') => {
		const point = { lat, lng, label };
		if (this.moving && this.selected !== null) {
			this.waypoints = this.waypoints.map((old, i) => (i === this.selected ? point : old));
			this.moving = false;
			return;
		}
		this.selected = null;
		this.waypoints = [...this.waypoints, point];
	};

	removeWaypoint = (index: number) => {
		this.waypoints = this.waypoints.filter((_, i) => i !== index);
		this.select(null);
	};

	select = (index: number | null) => {
		this.selected = index;
		this.moving = false;
	};

	undo = () => {
		this.waypoints = this.waypoints.slice(0, -1);
		this.select(null);
	};

	clear = () => {
		this.waypoints = [];
		this.summaries = emptySummaries();
		this.outside = false;
		this.select(null);
	};

	setMode = (mode: 'walk' | 'cycle' | 'drive') => {
		this.mode = mode;
	};

	setResults = (summaries: MeasureSummaries) => {
		this.summaries = summaries;
		this.loadFailed = false;
	};
}

export class Building3DStore {
	buildingName: string | null = $state(null);
	initialRoomCode: string | null = $state(null);
	initialEditMode: boolean = $state(false);

	open = (name: string, options?: { roomCode?: string; editMode?: boolean }) => {
		dismissEphemeralOverlays();
		this.buildingName = name;
		this.initialRoomCode = options?.roomCode ?? null;
		this.initialEditMode = options?.editMode ?? false;
	};

	close = () => {
		this.buildingName = null;
		this.initialRoomCode = null;
		this.initialEditMode = false;
	};
}
