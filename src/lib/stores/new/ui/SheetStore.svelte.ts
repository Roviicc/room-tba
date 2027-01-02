import type { BottomSheetSnap } from '#lib/utils/bottom-sheet-snap.js';

/** The phone sheet that carries a place, a list or directions. */
export default class SheetStore {
	snap: BottomSheetSnap = $state('peek');
	/** Viewport y of the sheet's top edge at rest, 0 while none is open. The
	 * map centers what was chosen in the strip above it. */
	top = $state(0);

	expand = () => {
		this.snap = 'expanded';
	};

	collapse = () => {
		this.snap = 'peek';
	};
}
