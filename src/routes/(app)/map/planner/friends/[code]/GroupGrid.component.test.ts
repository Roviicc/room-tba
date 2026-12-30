import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { freeCounts, type FreeWindow } from '#lib/utils/planner/friends.js';
import type { GroupMemberView } from '#lib/utils/planner/group-view.js';
import GroupGrid from './GroupGrid.svelte';

const slot = { dayIndex: 0, startMin: 600, endMin: 630 };
const member = (id: number, name: string): GroupMemberView => ({
	id,
	name,
	isOwner: id === 1,
	showClasses: false,
	changedAt: null,
	changed: null,
	updatedAt: null,
	blocks: [],
	stale: 0
});
const members = [
	member(1, 'Jo'),
	{
		...member(2, 'Sam'),
		blocks: [{ ...slot, courseCode: 'Private course', roomCode: 'Private room' }]
	},
	{
		...member(3, 'Ana'),
		showClasses: true,
		blocks: [{ ...slot, courseCode: 'CMSC 21', roomCode: 'ICS 2' }]
	}
];

function renderGrid(width: number, selected: FreeWindow | null = null, days = 5) {
	vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
		const threshold = Number(query.match(/(\d+)px/)?.[1]);
		const matches = query.includes('min-width') ? width >= threshold : width <= threshold;
		return Object.assign(new EventTarget(), { matches, media: query }) as MediaQueryList;
	});
	const onSelect = vi.fn();
	const counts = freeCounts(
		members.map((m) => m.blocks),
		days
	);
	const { container } = render(GroupGrid, { props: { counts, members, selected, onSelect } });
	return { container, onSelect };
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('Group availability', () => {
	test('opens a half hour and respects each person’s sharing settings', async () => {
		const { container, onSelect } = renderGrid(390, slot);
		expect(container.querySelectorAll('[data-slot]')).toHaveLength(8);
		const detail = screen.getByRole('region', { name: /Who is free Monday/ });
		expect(detail).toHaveTextContent('Jo');
		expect(detail).toHaveTextContent('Sam');
		expect(detail).toHaveTextContent('Ana (CMSC 21, ICS 2)');
		expect(detail).not.toHaveTextContent('Private');
		const selected = screen.getByRole('button', { name: 'Mon 10 to 10:30 AM, 1 of 3 free' });
		expect(selected).toHaveAttribute('aria-pressed', 'true');
		await fireEvent.click(selected);
		expect(onSelect).toHaveBeenCalledWith(null);
	});

	test('selecting part of a longer suggestion opens just that half hour', async () => {
		const { onSelect } = renderGrid(430, { ...slot, endMin: 690 });
		await fireEvent.click(screen.getByRole('button', { name: /Mon 10 to 10:30 AM/ }));
		expect(onSelect).toHaveBeenCalledWith(slot);
	});

	test('keeps all hours and Saturday accessible on narrow phones', async () => {
		const { container, onSelect } = renderGrid(320, null, 6);
		expect(container.querySelectorAll('[data-slot]')).toHaveLength(5);
		await fireEvent.click(screen.getByRole('button', { name: 'Sat' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Earlier times' }));
		const first = screen.getByRole('button', { name: /Sat 7 to 7:30 AM/ });
		await fireEvent.keyDown(first, { key: 'End' });
		const last = screen.getByRole('button', { name: /Sat 6:30 to 7 PM/ });
		expect(last).toHaveFocus();
		await fireEvent.click(last);
		expect(onSelect).toHaveBeenLastCalledWith({ dayIndex: 5, startMin: 1110, endMin: 1140 });
	});

	test('week view has one keyboard tab stop and horizontal half hours', async () => {
		const { container } = renderGrid(768);
		expect(container.querySelectorAll('[data-slot]')).toHaveLength(120);
		expect(container.querySelectorAll('[data-slot][tabindex="0"]')).toHaveLength(1);
		const start = screen.getByRole('button', { name: /Mon 9 to 9:30 AM/ });
		await fireEvent.keyDown(start, { key: 'ArrowDown' });
		const next = screen.getByRole('button', { name: /Mon 10 to 10:30 AM/ });
		expect(next).toHaveFocus();
		await fireEvent.keyDown(next, { key: 'ArrowRight' });
		expect(screen.getByRole('button', { name: /Mon 10:30 to 11 AM/ })).toHaveFocus();
	});
});
