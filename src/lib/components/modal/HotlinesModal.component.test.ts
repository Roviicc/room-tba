import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, test, vi } from 'vitest';
vi.mock('#lib/utils/context.js', () => ({ getToast: () => ({ show: () => {} }) }));

import HotlinesModal from './HotlinesModal.svelte';

describe('HotlinesModal', () => {
	test('renders every category and callable number', async () => {
		render(HotlinesModal);
		await fireEvent.click(screen.getByRole('button', { name: 'See all hotlines' }));

		expect(screen.getByRole('heading', { name: 'Emergency hotlines' })).toBeVisible();
		for (const category of ['Medical', 'University', 'Local', 'Student-led']) {
			expect(screen.getByRole('heading', { name: category })).toBeVisible();
		}

		expect(screen.getByRole('link', { name: /911/ })).toHaveAttribute('href', 'tel:911');
		const links = screen.getAllByRole('link');
		expect(links.length).toBeGreaterThan(10);
		for (const link of links) expect(link.getAttribute('href')).toMatch(/^tel:(\+63\d{9,10}|911)$/);
	});

	test('Save contacts downloads a vCard built on the device', async () => {
		const original = URL.createObjectURL;
		const createObjectURL = vi.fn(() => 'blob:hotlines');
		URL.createObjectURL = createObjectURL;
		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

		render(HotlinesModal);
		await fireEvent.click(screen.getByRole('button', { name: 'Save contacts' }));

		const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
		expect(blob.type).toContain('text/vcard');
		expect(click).toHaveBeenCalledTimes(1);
		click.mockRestore();
		URL.createObjectURL = original;
	});
});
