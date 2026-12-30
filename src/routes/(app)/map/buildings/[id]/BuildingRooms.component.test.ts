import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, test, vi } from 'vitest';
import BuildingRooms from './BuildingRooms.svelte';
import { captureRoomPosition, restoreRoomPosition } from './room-position.js';

vi.mock('#lib/utils/context.js', () => ({
	getTermStore: () => ({ terms: [] })
}));

const rooms = ['AFBED PHYSLAB', 'AFBED LR1', 'AFBED LR2', 'AFBED LR3'].map((code, id) => ({
	code,
	id,
	divisionName: id === 0 ? 'Physics' : null
}));
const props = {
	rooms,
	preview: false,
	showAll: vi.fn(),
	counts: new Map([
		[1, 0],
		[2, 9]
	])
};

describe('Building rooms', () => {
	test('shows a short preview with known counts and a link to the full list', async () => {
		render(BuildingRooms, { ...props, preview: true });
		expect(screen.getAllByRole('link')).toHaveLength(3);
		expect(screen.getByText('0 classes')).toBeVisible();
		expect(screen.getByText('9 classes')).toBeVisible();
		expect(screen.queryByText('AFBED LR3')).toBeNull();
		await fireEvent.click(screen.getByRole('button', { name: 'View all 4 rooms' }));
		expect(props.showAll).toHaveBeenCalledOnce();
	});

	test('filters by room code and clears back to the full list without losing focus', async () => {
		render(BuildingRooms, props);
		const field = screen.getByLabelText('Search rooms');
		await fireEvent.input(field, { target: { value: ' lr2 ' } });
		expect(screen.getByText('1 of 4 rooms')).toBeVisible();
		expect(screen.getByRole('link')).toHaveAttribute('href', '/map/rooms/2');
		await fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
		expect(field).toHaveFocus();
		expect(screen.getAllByRole('link')).toHaveLength(4);
	});

	test('handles an unmatched query separately from an empty building', async () => {
		const { rerender } = render(BuildingRooms, props);
		const field = screen.getByLabelText('Search rooms');
		await fireEvent.input(field, { target: { value: 'LR22' } });
		expect(screen.getByText('No matching rooms')).toBeVisible();
		await fireEvent.keyDown(field, { key: 'Escape' });
		expect(field).toHaveValue('');
		await rerender({ ...props, rooms: [] });
		expect(screen.getByText('No rooms listed for this building yet.')).toBeVisible();
		expect(screen.queryByLabelText('Search rooms')).toBeNull();
	});

	test('reopens the saved divisions before focusing a room on a long list', () => {
		const many = Array.from({ length: 16 }, (_, id) => ({
			id,
			code: `ROOM ${id}`,
			divisionName: id % 2 ? 'Physics' : 'Biology'
		}));
		const { container } = render(BuildingRooms, { ...props, rooms: many, counts: null });
		const groups = container.querySelectorAll('details');
		for (const group of groups) group.open = true;
		const saved = captureRoomPosition(container, 15);
		for (const group of groups) group.open = false;
		restoreRoomPosition(container, saved);
		expect(container.querySelectorAll('details[open]')).toHaveLength(2);
		expect(screen.getByRole('link', { name: 'ROOM 15' })).toHaveFocus();
		expect(screen.getByLabelText('Search rooms')).not.toHaveFocus();
	});

	test('can search a long list across closed division groups', async () => {
		const many = Array.from({ length: 16 }, (_, id) => ({
			id,
			code: `ROOM ${id}`,
			divisionName: id % 2 ? 'Physics' : 'Biology'
		}));
		render(BuildingRooms, { ...props, rooms: many, counts: null });
		expect(screen.getByText('Physics (8)')).toBeVisible();
		await fireEvent.input(screen.getByLabelText('Search rooms'), { target: { value: 'Biol' } });
		expect(screen.getAllByRole('link')).toHaveLength(8);
		expect(screen.queryByText('0 classes')).toBeNull();
	});
});
