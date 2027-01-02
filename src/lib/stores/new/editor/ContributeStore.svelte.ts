import type { SuggestTarget } from '#lib/utils/quick-suggest.js';

/** What a small suggestion is about, and how it was opened. */
export default class ContributeStore {
	target: SuggestTarget | null = $state.raw(null);
	/** Opened from the list of ways to help, so its page leads back there. */
	fromHub = $state(false);
	/** Set by "Fix a place": the place that opens next starts its form. */
	fixNext = $state(false);

	takeFix = () => {
		const fix = this.fixNext;
		this.fixNext = false;
		return fix;
	};
}
