import { noRoomNeededLabel } from '#lib/amis/room-scheduled-types.js';
import type { AgendaDay, AgendaEntry } from '#lib/utils/planner/today-agenda.js';

const dateLabel = new Intl.DateTimeFormat('en-PH', {
	month: 'long',
	day: 'numeric',
	timeZone: 'UTC'
});
const weekday = new Intl.DateTimeFormat('en-PH', { weekday: 'long', timeZone: 'UTC' });

export function dayLabel(day: AgendaDay) {
	return dateLabel.format(new Date(day.dateKey));
}

export function weekdayLabel(day: AgendaDay) {
	return weekday.format(new Date(day.dateKey));
}

export function classLabel(entry: AgendaEntry) {
	const types: Record<string, string> = { LEC: 'Lec', LAB: 'Lab', RCT: 'Rec' };
	return [entry.courseCode, types[entry.type] ?? entry.type, entry.section].join(' ');
}

export function locationLabel(entry: AgendaEntry) {
	return entry.roomCode ?? noRoomNeededLabel(entry.type) ?? 'Room TBA';
}

export function agendaParts(day: AgendaDay, now: Date) {
	const minutes = day.isToday ? ((now.getUTCHours() + 8) % 24) * 60 + now.getUTCMinutes() : -1;
	const earlier = day.entries.filter((entry) => entry.endMin <= minutes);
	const upcoming = day.entries.filter((entry) => entry.endMin > minutes);
	const [next, ...later] = upcoming;
	const remaining = next ? next.startMin - minutes : Infinity;
	const current = remaining <= 0;
	const starts = !day.isToday
		? day.title
		: current
			? 'In progress'
			: remaining > 60
				? 'Today'
				: `In ${remaining} ${remaining === 1 ? 'minute' : 'minutes'}`;
	return { earlier, next, later, current, starts };
}

export function directionsTo(
	entry: AgendaEntry,
	previous: AgendaEntry | undefined,
	rooms: Map<string, number>
) {
	const to = entry.roomCode && rooms.get(entry.roomCode);
	if (!to || !entry.roomCode) return null;
	const params = new URLSearchParams({ to: `room:${to}`, name: entry.roomCode });
	const from = previous?.roomCode && rooms.get(previous.roomCode);
	if (from && from !== to) params.set('from', `room:${from}`);
	return `/map/directions?${params}`;
}
