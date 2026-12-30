import { fireEvent, render, screen } from '@testing-library/svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import BuildingResult from './BuildingResult.svelte';

type Registration = { capture: () => unknown; restore: (state: unknown) => void };
let visit: Registration;
const termStore = { activeTermId: 102, terms: [{ id: 102 }, { id: 103 }], init: async () => {} };
const rows = ['BSC 1', 'BSC LAB A', 'BSC LAB B'].map((code, id) => ({
	code,
	id,
	divisionName: null
}));
const lists = new SvelteMap<number, typeof rows>();

vi.mock('$app/navigation', () => ({
	snapshot: (registration: Registration) => {
		visit = registration;
	}
}));
vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/map/buildings/2') }
}));
vi.mock('#lib/functions/rooms.remote.js', () => ({
	getRoomsByBuildingId: (id: number) => ({
		get current() {
			return lists.get(id);
		}
	})
}));
vi.mock('#lib/functions/organizations.remote.js', () => ({
	getOrgsByBuildingId: () => ({ current: [] })
}));
vi.mock('#lib/utils/context.js', () => ({
	getTermStore: () => termStore,
	getMapStore: () => ({ getRawInstance: () => undefined }),
	getMapTypeStore: () => ({ type: 'normal' }),
	getModalStore: () => ({ open: false }),
	getSearchInfo: () => ({ updateQuery: vi.fn() }),
	getSavedPlacesStore: () => ({ isSaved: () => false, record: vi.fn() }),
	getToast: () => ({ show: vi.fn() }),
	getUserLocation: () => ({ coords: null })
}));

const building = {
	id: 2,
	buildingName: 'Banyan Science Complex',
	buildingType: 'non-admin' as const,
	lat: 14.16,
	lon: 121.24,
	directions: '',
	imageUrl: null,
	crFacilities: null,
	streetViewPanoId: null,
	streetViewCaptured: null,
	streetViewDistanceM: null,
	streetViewCheckedAt: null,
	version: 1,
	updatedAt: '2026-01-01',
	lastEditedBy: null
};

describe('Building history', () => {
	beforeEach(() => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
		termStore.activeTermId = 102;
		lists.set(building.id, rows);
	});
	afterEach(() => vi.unstubAllGlobals());

	test('restores the filtered list, term, scroll and selected link after the rooms arrive', async () => {
		const first = render(BuildingResult, { building });
		await fireEvent.click(screen.getByRole('tab', { name: 'Rooms' }));
		const field = screen.getByLabelText('Search rooms');
		field.focus();
		await fireEvent.input(field, { target: { value: 'LAB B' } });
		screen.getByRole('region', { name: building.buildingName }).scrollTop = 82;
		const row = screen.getByRole('link', { name: 'BSC LAB B' });
		row.addEventListener('click', (event) => event.preventDefault());
		await fireEvent.click(row);
		const saved = visit.capture();
		first.unmount();

		termStore.activeTermId = 103;
		lists.clear();
		render(BuildingResult, { building });
		visit.restore(saved);
		expect(await screen.findByText('Loading rooms…')).toBeVisible();
		lists.set(building.id, rows);
		const restored = await screen.findByRole('link', { name: 'BSC LAB B' });
		await vi.waitFor(() => expect(restored).toHaveFocus());
		expect(screen.getByRole('tab', { name: 'Rooms' })).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByText('1 of 3 rooms')).toBeVisible();
		expect(screen.getByRole('region', { name: building.buildingName }).scrollTop).toBe(82);
		expect(termStore.activeTermId).toBe(102);
		const search = screen.getByLabelText('Search rooms');
		expect(search).toHaveValue('LAB B');
		expect(search).not.toHaveFocus();
		await fireEvent.keyDown(search, { key: 'Escape' });
		expect(search).toHaveValue('');
		expect(screen.getByText('BSC LAB A')).toBeVisible();
	});

	test('keeps a different building on its default tab', async () => {
		const first = render(BuildingResult, { building });
		await fireEvent.click(screen.getByRole('tab', { name: 'Rooms' }));
		const saved = visit.capture();
		first.unmount();
		render(BuildingResult, { building: { ...building, id: 3 } });
		visit.restore(saved);
		expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
		expect(screen.queryByLabelText('Search rooms')).toBeNull();
	});
});
