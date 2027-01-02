import { form, query } from '$app/server';
import {
	RoomCodesSchema,
	RoomCreateSchema,
	RoomProposalSchema,
	TableIdSchema
} from '#lib/schema/functions.js';
import {
	buildingsTable,
	collegesTable,
	divisionsTable,
	roomsTable
} from '#lib/server/db/schema.js';
import { db } from '#lib/utils/db.js';
import { error } from '@sveltejs/kit';
import { createRoom, updateRoom, type RoomCreateInput } from '#lib/services/admin/actions.js';
import { saveEntityCreate, saveEntityEdit } from '#lib/services/contribution/entity-edit.js';
import { eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';

/** Every room in one building, with its division name. */
export const getRoomsByBuildingId = query(TableIdSchema, async (id) => {
	return db
		.select({
			id: roomsTable.id,
			version: roomsTable.version,
			code: roomsTable.code,
			fullName: roomsTable.fullName,
			directions: roomsTable.directions,
			divisionName: divisionsTable.divisionName,
			collegeName: collegesTable.collegeName
		})
		.from(roomsTable)
		.leftJoin(divisionsTable, eq(divisionsTable.id, roomsTable.divisionId))
		.leftJoin(collegesTable, eq(collegesTable.id, roomsTable.collegeId))
		.where(eq(roomsTable.buildingId, id))
		.orderBy(roomsTable.code);
});

/** Every room of a college or an institute, with the building it is in. */
export const getRoomsOf = query(
	v.object({ parent: v.picklist(['college', 'division']), id: v.pipe(v.number(), v.integer()) }),
	({ parent, id }) =>
		db
			.select({
				id: roomsTable.id,
				code: roomsTable.code,
				fullName: roomsTable.fullName,
				buildingId: roomsTable.buildingId,
				buildingName: buildingsTable.buildingName,
				lat: buildingsTable.lat,
				lon: buildingsTable.lon
			})
			.from(roomsTable)
			.leftJoin(buildingsTable, eq(buildingsTable.id, roomsTable.buildingId))
			.where(eq(parent === 'college' ? roomsTable.collegeId : roomsTable.divisionId, id))
			.orderBy(buildingsTable.buildingName, roomsTable.code)
);

/** The room a class lists, by its code. */
export const getRoomIdByCode = query(v.pipe(v.string(), v.maxLength(80)), async (code) => {
	const [room] = await db
		.select({ id: roomsTable.id })
		.from(roomsTable)
		.where(eq(roomsTable.code, code));
	return room?.id ?? null;
});

/** The buildings these rooms are in, each room's id with its code. */
export const getBuildingsOfRooms = query(RoomCodesSchema, (codes) =>
	db
		.select({ id: roomsTable.id, code: roomsTable.code, buildingId: roomsTable.buildingId })
		.from(roomsTable)
		.where(inArray(roomsTable.code, codes))
);

/** One room by id. */
export const getRoomById = query(TableIdSchema, async (id) => {
	const [entry] = await db
		.select({
			id: roomsTable.id,
			code: roomsTable.code,
			fullName: roomsTable.fullName,
			category: roomsTable.category,
			imageUrl: roomsTable.imageUrl,
			updatedAt: roomsTable.updatedAt,
			description: roomsTable.description,
			directions: roomsTable.directions,
			version: roomsTable.version,
			buildingId: roomsTable.buildingId,
			buildingName: buildingsTable.buildingName,
			buildingDirections: buildingsTable.directions,
			lat: buildingsTable.lat,
			lon: buildingsTable.lon
		})
		.from(roomsTable)
		.leftJoin(buildingsTable, eq(buildingsTable.id, roomsTable.buildingId))
		.where(eq(roomsTable.id, id));

	if (!entry) error(404, 'Not found');

	return entry;
});

/** Editors publish a room edit. Everyone else files it as a proposal for review. */
export const addRoomSuggestion = form(RoomProposalSchema, async ({ meta, body }) => {
	const [current] = await db.select().from(roomsTable).where(eq(roomsTable.id, meta.entityId));
	if (!current) error(404, 'Not found');
	const result = await saveEntityEdit({
		entityType: 'room',
		meta,
		body,
		current,
		publish: (patch, editedBy) => updateRoom(meta.entityId, patch, meta.baseVersion, editedBy)
	});
	if (result.published) await getRoomById(String(meta.entityId)).refresh();
	return result;
});

/** Editors add a room to a building. Everyone else suggests one for review. */
export const addRoom = form(RoomCreateSchema, async ({ meta, body }) => {
	const result = await saveEntityCreate({
		entityType: 'create_room',
		meta,
		patch: body,
		publish: (patch, editedBy) => createRoom(patch as RoomCreateInput, editedBy)
	});
	if (result.published) await getRoomsByBuildingId(body.buildingId).refresh();
	return result;
});
