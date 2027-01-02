/** The time, kept current while a page that says "now" stays open. */
export class Clock {
	now = $state(new Date());

	constructor() {
		$effect(() => {
			const timer = setInterval(() => (this.now = new Date()), 30_000);
			return () => clearInterval(timer);
		});
	}
}
