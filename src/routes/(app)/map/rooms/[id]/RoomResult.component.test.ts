import { render, screen } from '@testing-library/svelte';
import { describe, expect, test, vi } from 'vitest';
import RoomResult from './RoomResult.svelte';

vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn() }));
vi.mock('$app/env/public', () => ({}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/map/rooms/1') } }));
vi.mock('#lib/functions/classes.remote.js', () => ({ getClassesByRoomId: vi.fn() }));
vi.mock('#lib/functions/final-exams.remote.js', () => ({ getFinalExams: vi.fn() }));
vi.mock('#lib/utils/context.js', () => ({
	getTermStore: () => ({
		activeTermId: null,
		activeTerm: null,
		terms: []
	}),
	getSheetStore: () => ({ origin: null, parent: null }),
	getAdminAuthStore: () => ({ canPublish: false }),
	getModalStore: () => ({ openModal: vi.fn() }),
	getSavedPlacesStore: () => ({ isSaved: () => false, record: vi.fn() }),
	getToast: () => ({ show: vi.fn() }),
	getUserLocation: () => ({ coords: null }),
	getContributeStore: () => ({ fixNext: false }),
	getMapToolsStore: () => ({ show: vi.fn() })
}));

const room = {
	id: 1,
	code: 'PS C-212',
	fullName: null,
	category: null,
	imageUrl: null,
	updatedAt: '2026-12-01 08:00:00',
	buildingDirections: null,
	description: 'The HPC room.',
	directions: 'Wing C, 2nd floor.',
	version: 1,
	buildingId: null,
	buildingName: null,
	lat: null,
	lon: null
};

describe('RoomResult', () => {
	test('shows the description above the directions', async () => {
		render(RoomResult, { room });

		const description = await screen.findByText('The HPC room.');
		const directions = screen.getByText('Wing C, 2nd floor.');
		expect(
			description.compareDocumentPosition(directions) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	test('shows no description paragraph when the room has none', async () => {
		render(RoomResult, { room: { ...room, description: null } });

		expect(await screen.findByText('Wing C, 2nd floor.')).toBeVisible();
		expect(screen.queryByText('The HPC room.')).toBeNull();
	});
});
