import type { BottomSheetSnap } from '#lib/utils/bottom-sheet-snap.js';

export type PageLink = { label: string; href: string };

/** The phone sheet that carries a place, a list or directions, and the way
 * back from it. */
export default class SheetStore {
	snap: BottomSheetSnap = $state('peek');
	/** Viewport y of the sheet's top edge at rest, 0 while none is open. The
	 * map centers what was chosen in the strip above it. */
	top = $state(0);
	/** The list an open place was chosen from. */
	origin: PageLink | null = $state(null);
	/** The page an open one belongs to (a room's building). */
	parent: PageLink | null = $state(null);

	expand = () => {
		this.snap = 'expanded';
	};

	collapse = () => {
		this.snap = 'peek';
	};
}
