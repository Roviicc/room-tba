import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import TodayScreen from './TodayScreen.svelte';
import { getRoomWalkMinutes } from '#lib/functions/directions.remote.js';
import PlannerStore from '#lib/stores/new/data/PlannerStore.svelte.js';
import TermStore from '#lib/stores/new/data/TermStore.svelte.js';
import type { ClassMapValue } from '#lib/utils/types.d.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/functions/classes.remote.js', () => ({
	getClassesByCourseCode: () => ({
		current: [
			{ roomCode: 'ICS MH1', roomId: 101 },
			{ roomCode: 'MB 101', roomId: 102 }
		]
	})
}));
vi.mock('#lib/functions/rooms.remote.js', () => ({
	getRoomById: () => ({
		current: { id: 101, code: 'ICS MH1', buildingName: 'ICS Building', lat: 14.16, lon: 121.24 }
	})
}));
vi.mock('#lib/functions/terms.remote.js', () => ({ getTerms: vi.fn() }));
vi.mock('#lib/functions/directions.remote.js', () => ({
	getRoomWalkMinutes: vi.fn(),
	getWalkingRoute: () => ({ current: undefined })
}));
vi.mock('#lib/utils/context.js', () => ({
	getPlannerStore: () => plannerStore,
	getTermStore: () => termStore,
	getSearchInfo: () => ({}),
	getTerrainStore: () => ({ enabled: false }),
	getMapStore: () => ({ getRawInstance: () => undefined })
}));

const termStore = new TermStore();
termStore.init = async () => {};
const plannerStore = new PlannerStore(() => termStore.activeTermId);

const row = (overrides: Partial<ClassMapValue>): ClassMapValue => ({
	id: 1,
	courseCode: 'CMSC 128',
	section: 'AB-1L',
	type: 'LEC',
	schedule: ['MW 07:00AM-08:00AM'],
	roomCode: 'ICS MH1',
	directions: null,
	courseTitle: 'Software Engineering',
	roomId: 1,
	termId: 1252,
	...overrides
});

describe('TodayScreen', () => {
	beforeEach(() => {
		// Only Date is faked: Svelte's scheduler still needs real timers.
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-07-27T04:00:00Z')); // Monday noon in Manila
		localStorage.clear();
		termStore.activeTermId = 1252;
		plannerStore.plans = [];
		plannerStore.activePlanIdByTerm = {};
		vi.mocked(getRoomWalkMinutes).mockReset();
	});

	afterEach(() => vi.useRealTimers());

	test('distinguishes a pending or failed term from an empty plan', async () => {
		termStore.activeTermId = null;
		render(TodayScreen);
		expect(screen.getByText('Loading your schedule…')).toBeVisible();
		expect(await screen.findByText('Couldn’t load your schedule')).toBeVisible();
		expect(screen.queryByText('Nothing planned yet')).toBeNull();
	});

	test('says when to leave for a class in another building', async () => {
		vi.mocked(getRoomWalkMinutes).mockResolvedValue({ 'MB 101|ICS MH1': 8 });
		plannerStore.addOffering([
			row({ courseCode: 'MATH 27', roomCode: 'MB 101', schedule: ['M 07:00AM-08:00AM'] })
		]);
		plannerStore.addOffering([row({ id: 2, schedule: ['M 08:10AM-09:00AM'] })]);
		render(TodayScreen);

		expect(await screen.findByText('Leave by 8:02 AM, 8 min walk from MB 101')).toBeVisible();
		expect(getRoomWalkMinutes).toHaveBeenCalledWith(['MB 101', 'ICS MH1']);
	});

	test('says nothing when the rooms are in one building', async () => {
		vi.mocked(getRoomWalkMinutes).mockResolvedValue({});
		plannerStore.addOffering([
			row({ courseCode: 'MATH 27', roomCode: 'MB 101', schedule: ['M 07:00AM-08:00AM'] })
		]);
		plannerStore.addOffering([row({ id: 2, roomCode: 'MB 102', schedule: ['M 08:10AM-09:00AM'] })]);
		render(TodayScreen);

		await vi.waitFor(() => expect(getRoomWalkMinutes).toHaveBeenCalled());
		expect(document.querySelector('.today-entry__leave')).toBeNull();
	});

	test('offers a plan, exams and calendar without requiring a class', () => {
		render(TodayScreen);
		expect(screen.getByText('Nothing planned yet')).toBeVisible();
		expect(screen.getByRole('link', { name: 'Add a class' })).toHaveAttribute(
			'href',
			'/map/planner'
		);
		expect(screen.getByRole('link', { name: 'Final exams' })).toHaveAttribute(
			'href',
			'/map/final-exams'
		);
		expect(screen.getByRole('link', { name: 'Academic calendar' })).toHaveAttribute(
			'href',
			'/map/calendar'
		);
	});

	test('keeps the earlier class and opens directions from its room to the upcoming class', async () => {
		vi.setSystemTime(new Date('2026-07-27T00:00:00Z'));
		vi.mocked(getRoomWalkMinutes).mockResolvedValue({ 'MB 101|ICS MH1': 8 });
		plannerStore.addOffering([
			row({ courseCode: 'MATH 27', roomCode: 'MB 101', schedule: ['M 07:00AM-08:00AM'] })
		]);
		plannerStore.addOffering([row({ id: 2, schedule: ['M 08:10AM-09:00AM'] })]);
		render(TodayScreen);

		expect(screen.getByText(/In 10 minutes/)).toBeVisible();
		expect(screen.getByText('Earlier today')).toBeVisible();
		expect(await screen.findByText('Leave by 8:02 AM')).toBeVisible();
		const link = screen.getByRole('link', { name: 'Directions' });
		const route = new URL(link.getAttribute('href') ?? '', 'https://example.test');
		expect(route.pathname).toBe('/map/directions');
		expect(route.searchParams.get('from')).toBe('room:102');
		expect(route.searchParams.get('to')).toBe('room:101');
		await fireEvent.click(screen.getByRole('button', { name: 'Route my day' }));
		expect(screen.getByRole('link', { name: 'Directions to ICS MH1' })).toBeVisible();
	});

	test('lets students browse upcoming free days and return to a completed day', async () => {
		plannerStore.addOffering([row({})]);
		render(TodayScreen);
		expect(screen.getByText('Done for today')).toBeVisible();
		const day = screen.getByRole('button', { name: 'Tuesday, July 28' });
		await fireEvent.click(day);
		expect(day).toHaveAttribute('aria-pressed', 'true');
		expect(screen.getByText('No classes this day')).toBeVisible();
		expect(screen.getByText('Wednesday, July 29')).toBeVisible();
		await fireEvent.click(screen.getByRole('button', { name: 'Monday, July 27' }));
		expect(screen.getByText('Done for today')).toBeVisible();
	});

	test('updates the current class at midnight in Manila', async () => {
		vi.setSystemTime(new Date('2026-07-26T23:30:00Z'));
		plannerStore.addOffering([row({})]);
		render(TodayScreen);
		expect(screen.getByText(/In progress/)).toBeVisible();
		vi.setSystemTime(new Date('2026-07-27T16:01:00Z'));
		await fireEvent(document, new Event('visibilitychange'));
		expect(screen.getByText('No classes today')).toBeVisible();
		expect(screen.getByRole('button', { name: 'Tuesday, July 28' })).toHaveAttribute(
			'aria-current',
			'date'
		);
	});
});
