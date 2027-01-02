import { describe, expect, test } from 'vitest';
import { hoursLine, sentWhen } from './quick-suggest.js';

const week = (days: string) => [...'MTWHFSU'].map((day) => days.includes(day));

describe('hoursLine', () => {
	test('writes days and times the way places do', () => {
		expect(hoursLine(week('MTWHF'), '07:00', '18:00')).toBe('Mon to Fri, 7 AM to 6 PM');
		expect(hoursLine(week('MWF'), '07:30', '12:00')).toBe('Mon, Wed, Fri, 7:30 AM to 12 PM');
		expect(hoursLine(week('MTWHFSU'), '00:00', '23:59')).toBe('Every day, 12 AM to 11:59 PM');
	});

	test('needs a day and both times', () => {
		expect(hoursLine(week(''), '07:00', '18:00')).toBeNull();
		expect(hoursLine(week('M'), '07:00', '')).toBeNull();
	});
});
