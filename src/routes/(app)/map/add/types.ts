export const ADD_TYPES = ['place', 'building', 'dorm', 'organization', 'room', 'event'] as const;

export type AddType = (typeof ADD_TYPES)[number];

export const ADD_LABELS: Record<AddType, string> = {
	place: 'Place',
	building: 'Building',
	dorm: 'Dorm',
	organization: 'Organization',
	room: 'Room',
	event: 'Event'
};

export const ADD_TITLES: Record<AddType, string> = {
	place: 'Add a place',
	building: 'Add a building',
	dorm: 'Add a dorm',
	organization: 'Add your org',
	room: 'Add a room',
	event: 'Add an event'
};
