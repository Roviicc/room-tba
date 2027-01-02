import { getContributeStore, getMapToolsStore } from '#lib/utils/context.js';
import type { SuggestTarget } from '#lib/utils/quick-suggest.js';

/** Asks one thing about the page that is open. Call while it sets up. */
export function suggester() {
	const contribute = getContributeStore();
	const mapTools = getMapToolsStore();
	return (target: SuggestTarget) => {
		contribute.target = target;
		contribute.fromHub = false;
		mapTools.show('suggest');
	};
}
