import { goto } from '$app/navigation';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import PlannerScreen from './PlannerScreen.svelte';
import { getClassesByCourseCode } from '#lib/functions/classes.remote.js';
import PlannerStore from '#lib/stores/new/data/PlannerStore.svelte.js';
import TermStore from '#lib/stores/new/data/TermStore.svelte.js';
import EscapeActions from '#lib/stores/new/ui/EscapeActionStack.svelte.js';
import ToastStore from '#lib/stores/new/ui/ToastStore.svelte.js';
import type { ClassMapValue } from '#lib/utils/types.d.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/functions/terms.remote.js', () => ({ getTerms: vi.fn() }));
vi.mock('#lib/functions/classes.remote.js', () => ({
	getClassesByCourseCode: vi.fn(async () => [])
}));
vi.mock('#lib/functions/final-exams.remote.js', () => ({ getFinalExams: vi.fn(async () => []) }));
vi.mock('#lib/utils/context.js', () => ({
	getPlannerStore: () => plannerStore,
	getFriendsStore: () => ({ memberships: [] }),
	getTermStore: () => termStore,
	getToast: () => toastStore,
	getSearchInfo: () => ({}),
	getEscapeActions: () => escapeActions
}));

const termStore = new TermStore();
termStore.init = async () => {};
const plannerStore = new PlannerStore(() => termStore.activeTermId);
const escapeActions = new EscapeActions();
const toastStore = new ToastStore();
const originalConfirm = window.confirm;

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

describe('PlannerScreen', () => {
	beforeEach(() => {
		localStorage.clear();
		sessionStorage.clear();
		vi.mocked(goto).mockClear();
		termStore.activeTermId = 1252;
		plannerStore.plans = [];
		plannerStore.activePlanIdByTerm = {};
		vi.mocked(getClassesByCourseCode).mockClear();
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({}))
		);
	});

	test('starts with course search and the empty timetable illustration', () => {
		render(PlannerScreen);
		expect(screen.getByRole('region', { name: 'Class Planner' })).toBeTruthy();
		expect(screen.getByPlaceholderText(/Search courses/i)).toBeVisible();
		expect(screen.getByText('No classes yet')).toBeVisible();
		expect(document.querySelectorAll('.planner-block')).toHaveLength(0);
	});

	test('creates an empty plan on term change and restores the original on return', async () => {
		render(PlannerScreen);
		await vi.waitFor(() => expect(plannerStore.activePlan?.termId).toBe(1252));
		const original = plannerStore.activePlan?.id;
		termStore.activeTermId = 1253;
		await vi.waitFor(() => expect(plannerStore.activePlan?.termId).toBe(1253));
		termStore.activeTermId = 1252;
		await vi.waitFor(() => expect(plannerStore.activePlan?.id).toBe(original));
		expect(plannerStore.plans).toHaveLength(2);
	});

	test('opens the chosen course from the empty plan and returns to the week after adding it', async () => {
		vi.mocked(getClassesByCourseCode).mockImplementation((async () => [
			row({ section: 'A' })
		]) as never);
		render(PlannerScreen);
		await vi.waitFor(() => expect(plannerStore.activePlan?.termId).toBe(1252));
		await fireEvent.input(screen.getByPlaceholderText('Search courses'), {
			target: { value: 'CMSC 128' }
		});
		await fireEvent.click(await screen.findByRole('button', { name: /CMSC 128.*section/ }));
		await fireEvent.click(screen.getByRole('button', { name: 'Add' }));
		expect(await screen.findByRole('button', { name: 'Undo' })).toBeVisible();
		await fireEvent.click(screen.getByRole('button', { name: 'View plan' }));
		expect(await screen.findByRole('group', { name: 'Week timetable' })).toBeVisible();
		vi.mocked(getClassesByCourseCode).mockImplementation((async () => []) as never);
	});

	test('renders grid blocks and section list for a seeded plan', async () => {
		const rows = [row({}), row({ id: 2, type: 'LAB', schedule: ['F 01:00PM-04:00PM'] })];
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
		plannerStore.addOffering(rows);
		render(PlannerScreen);
		// MW LEC = 2 blocks + F LAB = 1 block
		await vi.waitFor(() => expect(document.querySelectorAll('.planner-block')).toHaveLength(3));
		// Sections list groups by course: a "CMSC 128" header + its parts.
		await vi.waitFor(() =>
			expect(document.querySelector('.planner-offering__course')?.textContent).toContain('CMSC 128')
		);
		expect(
			[...document.querySelectorAll('.planner-offering__part-section')].map((el) =>
				el.textContent?.trim()
			)
		).toContain('AB-1L');
		expect(screen.getByText('No conflicts')).toBeVisible();
	});

	test('moves the phone window through Saturday without losing other meetings', async () => {
		const rows = [
			row({ schedule: ['MW 07:00AM-08:00AM'] }),
			row({ id: 2, type: 'LAB', schedule: ['S 01:00PM-03:00PM'] })
		];
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
		plannerStore.addOffering(rows);
		render(PlannerScreen);
		await vi.waitFor(() => expect(document.querySelectorAll('.planner-block')).toHaveLength(3));
		const visible = () =>
			[
				...document.querySelectorAll('.planner-grid__day:not(.outside) .planner-grid__day-label')
			].map((el) => el.textContent?.trim());
		await fireEvent.click(screen.getByRole('button', { name: 'Sat, 1 class' }));
		expect(visible()).toEqual(['Thu', 'Fri', 'Sat']);
		await fireEvent.click(screen.getByRole('button', { name: 'Mon, 1 class' }));
		expect(visible()).toEqual(['Mon', 'Tue', 'Wed']);
		await fireEvent.click(screen.getByRole('button', { name: 'List' }));
		expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
		expect(plannerStore.activePlan?.sections).toHaveLength(2);
	});

	test.each(['lecture', 'Close class details', 'Remove'])(
		'Escape on %s closes just the details and restores the exact meeting',
		async (target) => {
			const rows = [row({})];
			vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
			plannerStore.addOffering(rows);
			render(PlannerScreen);
			const day = await screen.findByRole('button', { name: 'Wed, 1 class' });
			await fireEvent.click(day);
			const lecture = document.querySelectorAll<HTMLButtonElement>('.planner-block__label')[1];
			lecture.focus();
			await fireEvent.click(lecture, { detail: target === 'lecture' ? 0 : 1 });
			const card = screen.getByRole('group', { name: 'Class details' });
			const focused =
				target === 'lecture' ? lecture : within(card).getByRole('button', { name: target });
			focused.focus();
			const escapePress = new KeyboardEvent('keydown', {
				key: 'Escape',
				bubbles: true,
				cancelable: true
			});
			await fireEvent(focused, escapePress);
			expect(escapePress.defaultPrevented).toBe(true);
			expect(screen.queryByRole('group', { name: 'Class details' })).toBeNull();
			expect(lecture).toHaveFocus();
			expect(day).toHaveAttribute('aria-pressed', 'true');
			expect(plannerStore.activePlan?.sections).toHaveLength(1);
			expect(goto).not.toHaveBeenCalled();
		}
	);

	test('Escape cancels a drag without navigating, swapping sections or opening details', async () => {
		const rows = [row({})];
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
		plannerStore.addOffering(rows);
		render(PlannerScreen);
		await fireEvent.click(await screen.findByRole('button', { name: 'Wed, 1 class' }));
		const lecture = document.querySelectorAll<HTMLButtonElement>('.planner-block__label')[1];
		await fireEvent.pointerDown(lecture, { pointerId: 1, pointerType: 'mouse', clientX: 12 });
		await fireEvent.pointerMove(lecture, { pointerId: 1, pointerType: 'mouse', clientX: 40 });
		expect(escapeActions.hasAction()).toBe(true);
		await fireEvent.keyDown(lecture, { key: 'Escape' });
		expect(escapeActions.hasAction()).toBe(false);
		expect(lecture).toHaveFocus();
		expect(document.querySelector('.planner-grid.dragging')).toBeNull();
		await fireEvent.pointerUp(lecture, { pointerId: 1, pointerType: 'mouse' });
		await fireEvent.click(lecture, { detail: 1 });
		expect(screen.queryByRole('group', { name: 'Class details' })).toBeNull();
		expect(plannerStore.activePlan?.sections[0]?.section).toBe('AB-1L');
		expect(goto).not.toHaveBeenCalled();
	});

	test('remembers List and Week after remount and returns from search without changing the preference', async () => {
		const rows = [row({})];
		plannerStore.addOffering(rows);
		const visit = () => {
			vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
			return render(PlannerScreen);
		};
		const first = visit();
		await fireEvent.click(await screen.findByRole('button', { name: 'List' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Back to plan' }));
		expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
		await fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
		await first.unmount();
		const second = visit();
		expect(await screen.findByRole('button', { name: 'List' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await fireEvent.click(screen.getByRole('button', { name: 'Week' }));
		await second.unmount();
		visit();
		expect(await screen.findByRole('button', { name: 'Week' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});

	test('keeps the view scoped to each plan and semester', async () => {
		const rows = [row({})];
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
		plannerStore.addOffering(rows);
		const original = plannerStore.activePlan?.id ?? '';
		render(PlannerScreen);
		await fireEvent.click(await screen.findByRole('button', { name: 'List' }));
		plannerStore.duplicatePlan(original);
		const expectView = (name: string) =>
			vi.waitFor(() =>
				expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
			);
		await expectView('Week');
		plannerStore.selectPlan(original);
		await expectView('List');
		termStore.activeTermId = 1253;
		plannerStore.addOffering([row({ termId: 1253, courseCode: 'MATH 27' })]);
		await expectView('Week');
		expect(plannerStore.activePlan?.sections.map((section) => section.courseCode)).toEqual([
			'MATH 27'
		]);
		termStore.activeTermId = 1252;
		await expectView('List');
		expect(plannerStore.activePlan?.sections.map((section) => section.courseCode)).toEqual([
			'CMSC 128'
		]);
	});

	test('shows conflict badge and outlines for overlapping sections', async () => {
		plannerStore.addOffering([row({})]);
		plannerStore.addOffering([
			row({
				id: 5,
				courseCode: 'MATH 27',
				section: 'B-2',
				schedule: ['M 07:30AM-08:30AM']
			})
		]);
		render(PlannerScreen);
		expect(await screen.findByText('1 conflict')).toBeVisible();
		expect(document.querySelectorAll('.planner-block--conflict').length).toBeGreaterThan(0);
		expect(screen.getByText('CMSC 128 AB-1L overlaps MATH 27 B-2')).toBeVisible();
		expect(document.querySelector('.planner-conflicts')?.textContent).toMatch(/Mon\s+7:30–8 AM/);
		const widths = [...document.querySelectorAll<HTMLElement>('.planner-block--conflict')].map(
			(el) => el.style.width
		);
		expect(widths.every((w) => w.includes('50%'))).toBe(true);
	});

	test('lists TBA sections under Unscheduled', async () => {
		plannerStore.addOffering([row({ courseCode: 'PE 2', section: 'C-1', schedule: ['TBA'] })]);
		render(PlannerScreen);
		expect(await screen.findByText('Unscheduled (TBA)')).toBeVisible();
		expect(document.querySelectorAll('.planner-block')).toHaveLength(0);
	});

	// Regression (#506 drag-to-switch-section): drag targets come from the
	// section alternatives loaded on mount.
	test('loads section alternatives on mount so drag-to-switch has targets', async () => {
		plannerStore.addOffering([row({})]);
		render(PlannerScreen);
		await vi.waitFor(() => {
			expect(getClassesByCourseCode).toHaveBeenCalledWith(
				expect.objectContaining({ courseCode: 'CMSC 128' })
			);
		});
	});

	test('links the plan to GradeSim for its term', async () => {
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => [row({})]) as never);
		plannerStore.addOffering([row({})]);
		render(PlannerScreen);
		const link = (await screen.findByText('Open in GradeSim')).closest('a');
		expect(link?.getAttribute('href')).toBe(
			'https://gradesim.uplb.tools/?take=CMSC%20128&term=1252#planner'
		);
	});

	test('embedded planner closes through the AMIS frame and exposes instructor slots', async () => {
		const rows = [row({})];
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => rows) as never);
		plannerStore.addOffering(rows);
		const postMessage = vi.fn();
		vi.stubGlobal('parent', { postMessage });
		render(PlannerScreen, { embedded: true });

		await vi.waitFor(() => expect(document.querySelector('[data-amis-instructor]')).toBeTruthy());
		const slot = document.querySelector('[data-amis-instructor]');
		expect(slot?.getAttribute('data-course')).toBe('CMSC 128');
		expect(slot?.getAttribute('data-section')).toBe('AB-1L');
		expect(slot?.getAttribute('data-type')).toBe('LEC');
		expect(document.querySelector('[data-amis-connect]')?.getAttribute('data-term')).toBe('1252');

		await fireEvent.click(screen.getByRole('button', { name: 'Close planner' }));
		expect(postMessage).toHaveBeenCalledWith(
			{ type: 'ROOM_TBA_PLANNER_CLOSE' },
			'https://amis.uplb.edu.ph'
		);
		vi.unstubAllGlobals();
	});

	test('embedded Open in GradeSim hands the courses to the AMIS frame', async () => {
		vi.mocked(getClassesByCourseCode).mockImplementationOnce((async () => [row({})]) as never);
		plannerStore.addOffering([row({})]);
		const onOpenGradeSim = vi.fn();
		render(PlannerScreen, { embedded: true, onOpenGradeSim });

		const link = await screen.findByRole('link', { name: /Open in GradeSim/i });
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		link.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
		expect(onOpenGradeSim).toHaveBeenCalledWith({ term: 1252, codes: ['CMSC 128'] });
	});

	test('lists stored instructor initials next to a planned section', async () => {
		plannerStore.addOffering([row({ instructorInitials: 'JPDC' })]);
		render(PlannerScreen);
		expect(await screen.findByText('JPDC')).toBeTruthy();
	});

	test('plan tabs switch between plans', async () => {
		plannerStore.addOffering([row({})]);
		plannerStore.createPlan();
		render(PlannerScreen);
		const tabs = screen.getAllByRole('tab');
		expect(tabs.map((t) => t.textContent?.trim())).toEqual(['Untitled Plan 1', 'Untitled Plan 2']);
	});

	test('Escape in the search box clears it instead of closing the planner', async () => {
		render(PlannerScreen);
		const search = screen.getByPlaceholderText(/Search courses/i) as HTMLInputElement;
		await Promise.resolve();
		search.focus();
		await fireEvent.input(search, { target: { value: 'CHEM' } });
		await fireEvent.keyDown(search, { key: 'Escape' });
		expect(search.value).toBe('');
		expect(screen.getByRole('region', { name: 'Class Planner' })).toBeTruthy();
	});

	test('asks before deleting a plan that has classes', async () => {
		plannerStore.addOffering([row({})]);
		const label = plannerStore.activePlan?.label ?? '';
		const confirm = vi.fn(() => false);
		window.confirm = confirm;
		render(PlannerScreen);

		await fireEvent.click(await screen.findByRole('button', { name: `Delete ${label}` }));
		expect(confirm).toHaveBeenCalledWith(expect.stringContaining('1 class'));
		expect(plannerStore.activePlan?.sections).toHaveLength(1);

		confirm.mockReturnValue(true as never);
		await fireEvent.click(await screen.findByRole('button', { name: `Delete ${label}` }));
		expect(plannerStore.activePlan?.sections ?? []).toHaveLength(0);
		window.confirm = originalConfirm;
	});

	test('deletes an empty plan without asking', async () => {
		plannerStore.ensurePlanForActiveTerm();
		const label = plannerStore.activePlan?.label ?? '';
		const confirm = vi.fn(() => true);
		window.confirm = confirm;
		render(PlannerScreen);

		await fireEvent.click(await screen.findByRole('button', { name: `Delete ${label}` }));
		expect(confirm).not.toHaveBeenCalled();
		window.confirm = originalConfirm;
	});
});
