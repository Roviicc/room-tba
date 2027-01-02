import { query } from '$app/server';
import { count, eq } from 'drizzle-orm';
import * as v from 'valibot';
import { isStudentOrganization, orgCategoryLabel } from '#lib/constants/content/categories/org.js';
import { placeDirectoryLabel, placeKind } from '#lib/constants/content/categories/place.js';
import {
	buildingsTable,
	dormsTable,
	organizationsTable,
	placesTable,
	roomsTable
} from '#lib/server/db/schema.js';
import { db } from '#lib/utils/db.js';
import { displayOrgName } from '#lib/utils/directory-labels.js';
import { freePhoto } from '#lib/utils/landmark-images.js';
import type { PinKind } from '#lib/utils/map/map-filters.js';
import { dijkstra, nearestNodeIndex } from '#lib/utils/travel-graph/engine.js';
import { loadTravelGraph } from '#lib/utils/travel-graph/load.js';

/** Anything with a page of its own that a list, a card or a pin can show. */
export type CampusSpot = {
	kind: PinKind;
	href: string;
	version: number;
	name: string;
	/** What it is, in a word or two; a building says how many rooms it has. */
	detail: string | null;
	image: string | null;
	lat: number | null;
	lon: number | null;
	/** Dorms only. */
	isUpManaged?: boolean | null;
	gender?: string | null;
	category?: string | null;
};

/** Every building, dorm, place and organization, by name. */
export const getCampusSpots = query(async (): Promise<CampusSpot[]> => {
	const [buildings, rooms, dorms, places, organizations] = await Promise.all([
		db.select().from(buildingsTable),
		db
			.select({ buildingId: roomsTable.buildingId, rooms: count() })
			.from(roomsTable)
			.groupBy(roomsTable.buildingId),
		db.select().from(dormsTable),
		db.select().from(placesTable),
		db
			.select({ org: organizationsTable, lat: buildingsTable.lat, lon: buildingsTable.lon })
			.from(organizationsTable)
			.leftJoin(buildingsTable, eq(buildingsTable.id, organizationsTable.buildingId))
	]);
	const roomsIn = new Map(rooms.map((row) => [row.buildingId, row.rooms]));
	const spots: CampusSpot[] = [
		...buildings.map((row) => {
			const inside = roomsIn.get(row.id);
			return {
				kind: 'building' as const,
				href: `/map/buildings/${row.id}`,
				version: row.version,
				name: row.buildingName,
				detail: inside ? `${inside} ${inside === 1 ? 'room' : 'rooms'}` : null,
				category: row.buildingType === 'admin' ? 'Administrative' : 'Class building',
				image: freePhoto('building', row.buildingName, row.imageUrl),
				lat: row.lat,
				lon: row.lon
			};
		}),
		...dorms.map((row) => ({
			kind: 'dorm' as const,
			href: `/map/dorms/${row.id}`,
			version: row.version,
			name: row.dormName,
			detail: row.isUpManaged ? 'UP dorm' : 'Private dorm',
			image: freePhoto('dorm', row.dormName, row.imageUrl),
			lat: row.lat,
			lon: row.lon,
			isUpManaged: row.isUpManaged,
			gender: row.gender
		})),
		...places.map((row) => ({
			kind: placeKind(row.category),
			href: `/map/places/${row.id}`,
			version: row.version,
			name: row.name,
			detail: placeDirectoryLabel(row.category),
			image: freePhoto('place', row.name, row.imageUrl),
			lat: row.lat,
			lon: row.lon
		})),
		...organizations.map(({ org, lat, lon }) => {
			const student = isStudentOrganization(org.category);
			return {
				kind: student ? ('organization' as const) : ('office' as const),
				href: `/map/organizations/${org.id}`,
				version: org.version,
				name: student ? displayOrgName(org.name) : org.name,
				// Every row of the student list is one; only say so when it is not.
				detail: org.category === 'student-org' ? null : orgCategoryLabel(org.category),
				category: org.category,
				image: freePhoto('organization', org.name, org.imageUrl),
				// Its own pin, or the building it is in.
				lat: org.lat ?? lat,
				lon: org.lon ?? lon
			};
		})
	];
	return spots.sort((a, b) => a.name.localeCompare(b.name));
});

/** Walking seconds from a point to every spot the campus paths reach. */
export const getWalksFrom = query(
	v.object({ lat: v.number(), lon: v.number() }),
	async ({ lat, lon }): Promise<Record<string, number>> => {
		const [graph, spots] = await Promise.all([loadTravelGraph(), getCampusSpots()]);
		const { seconds } = dijkstra(graph, nearestNodeIndex(graph, lat, lon), 'walk');
		return Object.fromEntries(
			spots.flatMap((spot) => {
				if (spot.lat == null || spot.lon == null) return [];
				const walk = seconds[nearestNodeIndex(graph, spot.lat, spot.lon)];
				return Number.isFinite(walk) ? [[spot.href, walk]] : [];
			})
		);
	}
);
