import { noRoomNeededLabel } from '#lib/amis/room-scheduled-types.js';
import type { SearchInfoState } from '#lib/stores/store-types.js';
import type { Building, DormData, EntityType, EventData, OrgData, PlaceData } from './types';

type Suggestion = {
	value: string;
	entityId?: number;
	category: Exclude<SearchInfoState['category'], null>;
	eventSlug?: string;
	building?: Building;
	event?: EventData;
};

const MAX_SUGGESTIONS = 8;
const MAX_PER_CATEGORY = 4;

function takeMatches<T>(
	items: T[],
	predicate: (item: T) => boolean,
	map: (item: T) => Suggestion
): Suggestion[] {
	const out: Suggestion[] = [];
	for (const item of items) {
		if (!predicate(item)) continue;
		out.push(map(item));
		if (out.length >= MAX_PER_CATEGORY) break;
	}
	return out;
}

const COURSE_CODE_QUERY = /^([A-Za-z]{2,8})\s*(\d{1,4}[A-Za-z]?)$/;

/** "cmsc12" gives "CMSC 12". Null when the query isn't shaped like a course code. */
export function normalizeCourseQuery(query: string): string | null {
	const match = COURSE_CODE_QUERY.exec(query.trim());
	return match ? `${match[1].toUpperCase()} ${match[2].toUpperCase()}` : null;
}

type ClassRow = {
	id: number;
	courseCode: string | null;
	section: string | null;
	type: string | null;
	schedule: string[] | null;
	roomId: number | null;
	roomCode: string | null;
};

/** Sections of the course the query names. Sections of exactly that course hide longer codes it prefixes. */
export function classSuggestions(course: string, rows: ClassRow[]) {
	const exact = rows.filter((row) => row.courseCode?.toUpperCase() === course);
	return (exact.length ? exact : rows).map((row) => ({
		id: row.id,
		value: [row.courseCode, row.section].filter(Boolean).join(' '),
		roomId: row.roomId,
		courseCode: row.courseCode,
		section: row.section,
		secondary:
			[row.roomCode ?? noRoomNeededLabel(row.type) ?? 'No room listed', row.schedule?.[0]]
				.filter(Boolean)
				.join(', ') || null
	}));
}

/** "PSLH 1" gives "PSLH". Null when the query has no trailing number or nothing would be left. */
export function closeMatchQuery(query: string): string | null {
	const stem = query.trim().replace(/[\s-]*\d+[a-z]?$/i, '');
	return stem.length >= 2 && stem !== query.trim() ? stem : null;
}

export function buildEntitySuggestions(
	searchString: string,
	data: {
		loaded: boolean;
		filteredBuildings: Building[];
		filteredDorms: DormData[];
		colleges: { collegeName: string }[];
		divisions: { divisionName: string }[];
		events: EventData[];
		organizations: OrgData[];
		places: PlaceData[];
	}
): Suggestion[] {
	const needle = searchString.trim().toLowerCase();
	if (needle === '' || !data.loaded) return [];

	const suggestions = [
		...takeMatches(
			data.filteredBuildings,
			({ buildingName }) => buildingName.toLowerCase().includes(needle),
			(b) => ({ value: b.buildingName, category: 'building', building: b })
		),
		...takeMatches(
			data.colleges,
			({ collegeName }) => collegeName.toLowerCase().includes(needle),
			({ collegeName }) => ({ value: collegeName, category: 'college' })
		),
		...takeMatches(
			data.divisions,
			({ divisionName }) => divisionName.toLowerCase().includes(needle),
			({ divisionName }) => ({ value: divisionName, category: 'division' })
		),
		...takeMatches(
			data.filteredDorms,
			({ dormName, shortName }) =>
				dormName.toLowerCase().includes(needle) ||
				Boolean(shortName?.toLowerCase().includes(needle)),
			({ dormName, id }) => ({
				value: dormName,
				category: 'dorm',
				entityId: id
			})
		),
		...takeMatches(
			data.events,
			({ title, description }) =>
				title.toLowerCase().includes(needle) ||
				Boolean(description?.toLowerCase().includes(needle)),
			(e) => ({
				value: e.title,
				category: 'event',
				eventSlug: e.slug,
				event: e
			})
		),
		...takeMatches(
			data.organizations,
			({ name, description }) =>
				name.toLowerCase().includes(needle) || Boolean(description?.toLowerCase().includes(needle)),
			({ name, id }) => ({
				value: name,
				category: 'organization',
				entityId: id
			})
		),
		...takeMatches(
			data.places,
			({ name, description }) =>
				name.toLowerCase().includes(needle) || Boolean(description?.toLowerCase().includes(needle)),
			({ name, id }) => ({ value: name, category: 'place', entityId: id })
		)
	];

	return suggestions
		.sort(({ value: a }, { value: b }) => a.toLowerCase().localeCompare(b.toLowerCase()))
		.slice(0, MAX_SUGGESTIONS);
}

/** One line of the search results. */
export type SearchRow = {
	category: EntityType | 'trail' | 'class';
	value: string;
	secondary?: string | null;
	/** Missing for a class with no room yet. */
	href?: string;
};

function isWordStart(haystack: string, index: number): boolean {
	return index === 0 || !/[a-z0-9]/.test(haystack[index - 1] ?? '');
}

/** Index of the best occurrence: the first word-start hit, else the first hit. */
function bestMatchIndex(haystack: string, needle: string): number {
	let first = -1;
	let index = haystack.indexOf(needle);
	while (index !== -1) {
		if (isWordStart(haystack, index)) return index;
		if (first === -1) first = index;
		index = haystack.indexOf(needle, index + 1);
	}
	return first;
}

/**
 * The part of `label` to bold for `query`: only the matched characters, and
 * only when the match starts a word (so "PS" never lights up "EPSILON", and
 * "(ICS)" bolds "ICS" without the bracket). null = no highlight.
 */
export function matchHighlightRange(label: string, query: string): [number, number] | null {
	const needle = query.trim().toLowerCase();
	if (needle === '') return null;
	const haystack = label.toLowerCase();
	const index = bestMatchIndex(haystack, needle);
	if (index === -1 || !isWordStart(haystack, index)) return null;
	return [index, index + needle.length];
}

const GROUP_LABEL: Partial<Record<SearchRow['category'], string>> = {
	building: 'Places',
	dorm: 'Places',
	place: 'Places',
	trail: 'Places',
	room: 'Rooms',
	class: 'Classes',
	college: 'Offices and orgs',
	division: 'Offices and orgs',
	organization: 'Offices and orgs',
	event: 'Events'
};

/** Results under headings by kind, names that start with the query first. */
export function groupSuggestions(
	rows: SearchRow[],
	query: string
): { label: string | null; items: SearchRow[] }[] {
	const sorted = rows.toSorted(
		(a, b) =>
			Number(!matchHighlightRange(a.value, query)) - Number(!matchHighlightRange(b.value, query))
	);
	const groups = Map.groupBy(sorted, (row) => GROUP_LABEL[row.category] ?? 'Other');
	if (groups.size === 1) return [{ label: null, items: sorted }];
	return [...groups].map(([label, items]) => ({ label, items }));
}
