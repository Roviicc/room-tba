import { query } from '$app/server';
import { buildingsTable, placesTable } from '#lib/server/db/schema.js';
import { placeKind } from '#lib/constants/content/categories/place.js';
import { db } from '#lib/utils/db.js';
import { freePhoto } from '#lib/utils/landmark-images.js';
import type { SuggestTarget } from '#lib/utils/quick-suggest.js';
import { asc } from 'drizzle-orm';

export type HelpWanted = { missing: string; icon: string; target: SuggestTarget };

/** What the map still lacks: one place for each kind of gap. */
export const getHelpWanted = query(async (): Promise<HelpWanted[]> => {
	const [buildings, places] = await Promise.all([
		db.select().from(buildingsTable).orderBy(asc(buildingsTable.buildingName)),
		db.select().from(placesTable).orderBy(asc(placesTable.name))
	]);
	const place = places.find(
		(row) => !row.hours && ['food', 'service'].includes(placeKind(row.category))
	);
	const noPhoto = buildings.find((row) => !freePhoto('building', row.buildingName, row.imageUrl));
	const noComfort = buildings.find(
		(row) => row !== noPhoto && row.buildingType !== 'admin' && !row.crFacilities?.length
	);
	const spot = ({ lat, lon }: { lat: number | null; lon: number | null }) =>
		lat === null || lon === null ? undefined : { lat, lng: lon };
	const building = (
		row: (typeof buildings)[number],
		kind: SuggestTarget['kind']
	): SuggestTarget => ({
		kind,
		entityType: 'building',
		id: row.id,
		version: row.version,
		name: row.buildingName,
		imageUrl: row.imageUrl,
		crFacilities: [],
		at: spot(row)
	});
	return [
		...(place
			? [
					{
						missing: 'No opening hours yet',
						icon: 'store',
						target: {
							kind: 'hours' as const,
							entityType: 'place' as const,
							id: place.id,
							version: place.version,
							name: place.name,
							at: spot(place)
						}
					}
				]
			: []),
		...(noPhoto
			? [{ missing: 'No photo yet', icon: 'building', target: building(noPhoto, 'photo') }]
			: []),
		...(noComfort
			? [
					{
						missing: 'Nothing about its comfort rooms yet',
						icon: 'building',
						target: building(noComfort, 'comfort')
					}
				]
			: [])
	];
});
