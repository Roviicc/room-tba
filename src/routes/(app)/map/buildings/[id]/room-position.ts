export interface RoomPosition {
	scrollTop: number;
	roomId: number | null;
	openDivisions: string[];
}

export function captureRoomPosition(sheet: HTMLElement, roomId: number | null): RoomPosition {
	return {
		scrollTop: sheet.scrollTop,
		roomId,
		openDivisions: Array.from(
			sheet.querySelectorAll<HTMLDetailsElement>('details[data-division][open]'),
			(group) => group.dataset.division ?? ''
		)
	};
}

export function restoreRoomPosition(sheet: HTMLElement, position: RoomPosition) {
	for (const group of sheet.querySelectorAll<HTMLDetailsElement>('details[data-division]')) {
		group.open = position.openDivisions.includes(group.dataset.division ?? '');
	}

	const row =
		position.roomId == null
			? null
			: sheet.querySelector<HTMLAnchorElement>(`a[data-room-id="${position.roomId}"]`);
	// A room might have moved divisions since this history entry was saved.
	const group = row?.closest('details');
	if (group) group.open = true;
	sheet.scrollTop = position.scrollTop;
	if (!row) return;

	row.focus({ preventScroll: true });
	// The keyboard can close or the device can rotate while the room is open.
	// Keep the saved offset when possible, scrolling only the sheet if necessary.
	const ensureVisible = () => {
		if (document.activeElement !== row) return;
		const bounds = sheet.getBoundingClientRect();
		const target = row.getBoundingClientRect();
		if (target.top < bounds.top) sheet.scrollTop += target.top - bounds.top;
		else if (target.bottom > bounds.bottom) sheet.scrollTop += target.bottom - bounds.bottom;
	};
	// Measure against the final height when Rooms is still expanding from Overview.
	const animations = sheet.getAnimations?.() ?? [];
	if (animations.length) {
		void Promise.allSettled(animations.map((animation) => animation.finished)).then(ensureVisible);
	} else ensureVisible();
}
