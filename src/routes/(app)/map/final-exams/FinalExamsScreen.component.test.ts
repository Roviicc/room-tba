import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FinalExamRow } from '#lib/utils/types.d.ts';
import FinalExamsScreen from './FinalExamsScreen.svelte';

const refresh = vi.fn(async () => {});
const request: {
	current?: FinalExamRow[];
	error?: Error;
	loading: boolean;
	refresh: typeof refresh;
} = {
	loading: false,
	refresh
};
vi.mock('#lib/functions/final-exams.remote.js', () => ({ getFinalExams: () => request }));
vi.mock('#lib/utils/context.js', () => ({
	getTermStore: () => ({
		activeTermId: 1252,
		terms: [],
		init: async () => {}
	})
}));

const exam: FinalExamRow = {
	id: 1,
	termId: 1252,
	courseCode: 'CHEM 112',
	courseTitle: 'Physical Chemistry II',
	section: 'Lec E',
	examDate: '2027-05-17',
	startsAt: '07:00:00',
	endsAt: '09:00:00',
	roomCode: 'CEAT B100',
	roomId: 23,
	source: 'OUR'
};

describe('Final exams', () => {
	beforeEach(() => {
		request.current = [
			exam,
			{
				...exam,
				id: 2,
				courseCode: 'CHEM 32.1',
				section: null,
				courseTitle: null,
				roomCode: null,
				roomId: null
			}
		];
		request.loading = false;
		request.error = undefined;
		refresh.mockClear();
	});

	test('groups by date and only links assigned rooms', async () => {
		render(FinalExamsScreen);
		expect(screen.getByRole('heading', { name: 'Monday, May 17' })).toBeVisible();
		expect(screen.getByText('2 exams')).toBeVisible();
		expect(screen.getByRole('link', { name: /CEAT B100/ })).toHaveAttribute(
			'href',
			'/map/rooms/23'
		);
		expect(screen.getByText('Room TBA')).toBeVisible();
		expect(screen.queryByRole('link', { name: /Room TBA/ })).toBeNull();
		await fireEvent.click(screen.getByRole('button', { name: 'About these times' }));
		expect(screen.getByText(/OUR\/registrar releases/)).toBeVisible();
	});

	test('filters by title, section or room and can clear a search with no results', async () => {
		render(FinalExamsScreen);
		const input = screen.getByRole('searchbox');
		for (const value of ['physical', 'lec E', 'B100']) {
			await fireEvent.input(input, { target: { value } });
			expect(screen.getByText('1 exam')).toBeVisible();
		}
		await fireEvent.input(input, { target: { value: 'unknown' } });
		expect(screen.getByText('No matching exams')).toBeVisible();
		await fireEvent.click(screen.getByText('Clear search'));
		expect(input).toHaveValue('');
		expect(input).toHaveFocus();
		expect(screen.getByText('2 exams')).toBeVisible();
	});

	test('exposes a retry with the previous search when loading fails', async () => {
		request.current = undefined;
		request.error = new Error('offline');
		render(FinalExamsScreen, { filter: 'CHEM' });
		await fireEvent.click(screen.getByText('Try again'));
		expect(refresh).toHaveBeenCalledOnce();
		expect(screen.getByRole('searchbox')).toHaveValue('CHEM');
		expect(screen.queryByText('No exams for this term')).toBeNull();
	});

	test('links to the calendar for an unpublished term', () => {
		request.current = [];
		render(FinalExamsScreen);
		expect(screen.getByText('No exams for this term')).toBeVisible();
		expect(screen.getByRole('link', { name: 'See academic calendar' })).toHaveAttribute(
			'href',
			'/map/calendar'
		);
	});

	test('shows loading while awaiting a response', () => {
		request.loading = true;
		request.current = undefined;
		render(FinalExamsScreen);
		expect(screen.getByText('Loading final exams…')).toBeVisible();
		expect(screen.queryByText('No exams for this term')).toBeNull();
	});
});
