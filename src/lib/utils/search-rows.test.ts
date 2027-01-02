import { expect, test } from 'vitest';
import { groupSuggestions, matchHighlightRange } from './search-suggestions.js';

test('results come under headings, names starting with the query first', () => {
	const groups = groupSuggestions(
		[
			{ category: 'building', value: 'Animal Physiology', href: '/a' },
			{ category: 'room', value: 'PHYS 1', href: '/b' },
			{ category: 'dorm', value: 'Biophysics Hall', href: '/c' }
		],
		'phys'
	);
	expect(groups.map((group) => group.label)).toEqual(['Places', 'Rooms']);
	expect(groups[0].items.map((row) => row.href)).toEqual(['/a', '/c']);
});

test('one kind of result needs no heading', () => {
	expect(groupSuggestions([{ category: 'room', value: 'PS 1' }], 'ps')[0].label).toBeNull();
});

test('only a match that starts a word is bold', () => {
	expect(matchHighlightRange('EPSILON', 'ps')).toBeNull();
	expect(matchHighlightRange('Room PS 1', 'ps')).toEqual([5, 7]);
});
