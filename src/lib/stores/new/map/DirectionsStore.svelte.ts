export type TripEnd = 'from' | 'via' | 'to';

/** What is happening on the directions page; the trip itself is in its address. */
export default class DirectionsStore {
	/** The end being chosen. */
	picking: TripEnd | null = $state(null);
	/** Choosing by moving the map under a pin. */
	onMap = $state(false);
	navigating = $state(false);
	/** How many steps the rider said are behind them. GPS can lag or be
	 * missing, so their word moves the trip on and GPS never pulls it back. */
	reached = $state(0);
	/** "Keep this one" on the off-route note: do not ask again on this trip. */
	keepRoute = $state(false);

	pickOnMap = (end: TripEnd) => {
		this.picking = end;
		this.onMap = true;
	};

	stopPicking = () => {
		this.picking = null;
		this.onMap = false;
	};

	start = () => {
		this.stopPicking();
		this.restart();
		this.navigating = true;
	};

	/** Same trip, from its first step. */
	restart = () => {
		this.reached = 0;
		this.keepRoute = false;
	};

	reset = () => {
		this.stopPicking();
		this.restart();
		this.navigating = false;
	};
}
