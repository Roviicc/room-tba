import { render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import PlaceHeader from './PlaceHeader.svelte';

const sheet = vi.hoisted(() => ({
	origin: null as { label: string; href: string } | null,
	parent: null as unknown
}));
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/map/dorms/4') } }));
vi.mock('#lib/utils/context.js', () => ({
	getSavedPlacesStore: () => ({ isSaved: () => false, record: vi.fn(), toggle: vi.fn() }),
	getSheetStore: () => sheet,
	getToast: () => ({ show: vi.fn() }),
	getUserLocation: () => ({ requestLocation: vi.fn() })
}));

describe('PlaceHeader', () => {
	beforeEach(() => {
		sheet.origin = null;
	});

	test('leads to directions by the place itself, and closes to the map', () => {
		render(PlaceHeader, {
			title: 'International House',
			label: 'UP dorm',
			facts: 'Co-ed',
			at: { lat: 14.16, lon: 121.24 },
			to: 'dorm:4'
		});
		expect(screen.getByText('UP dorm, Co-ed')).toBeVisible();
		expect(screen.getByRole('link', { name: /Get directions/ })).toHaveAttribute(
			'href',
			'/map/directions?to=dorm%3A4&name=International+House'
		);
		expect(screen.getByRole('link', { name: 'Close International House' })).toHaveAttribute(
			'href',
			'/map'
		);
		expect(screen.queryByRole('link', { name: /Back to/ })).toBeNull();
	});

	test('goes back to the list it was chosen from, or to the page it belongs to', () => {
		sheet.origin = { label: 'Dorms', href: '/map/dorms?type=up' };
		const list = render(PlaceHeader, { title: 'International House' });
		expect(screen.getByRole('link', { name: 'Back to Dorms' })).toHaveAttribute(
			'href',
			'/map/dorms?type=up'
		);
		list.unmount();
		render(PlaceHeader, {
			title: 'PSLH A',
			parent: { label: 'Physical Sciences Building', href: '/map/buildings/35' }
		});
		expect(screen.getByRole('link', { name: /Physical Sciences Building/ })).toHaveAttribute(
			'href',
			'/map/buildings/35'
		);
		expect(screen.queryByRole('link', { name: 'Back to Dorms' })).toBeNull();
	});

	test('has no directions without a pin', () => {
		render(PlaceHeader, { title: 'Org with no pin' });
		expect(screen.queryByRole('link', { name: /Get directions/ })).toBeNull();
		expect(screen.getByRole('button', { name: 'Save' })).toBeVisible();
	});
});
