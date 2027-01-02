/** "/map/dorms/4" gives "dorm:4", a point directions understand. Null for a
 * page that is no one place. */
export function pointOfPage(href: string): string | null {
	const match = /^\/map\/(building|room|dorm|organization|place)s\/(\d+)$/.exec(href);
	return match && `${match[1]}:${match[2]}`;
}
