const TRAIL_KEY = 'makiling-trail-layer';

/** What is drawn on the map for as long as someone wants it there. */
export default class LayersStore {
	/** Highlights the buildings of the plan's classes. */
	myClasses = $state(false);
	/** Every jeep and bus route. */
	jeeps = $state(false);
	/** Remembered across visits. */
	trail = $state(false);

	constructor() {
		if (typeof localStorage === 'undefined') return;
		this.trail = localStorage.getItem(TRAIL_KEY) === 'true';
	}

	setTrail = (on: boolean) => {
		this.trail = on;
		localStorage.setItem(TRAIL_KEY, String(on));
	};
}
