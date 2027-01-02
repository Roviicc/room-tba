/** A theme color as the map needs it: MapLibre cannot read CSS variables. */
export function themeColor(name: string): string {
	if (typeof document === 'undefined') return '#000';
	return getComputedStyle(document.documentElement).getPropertyValue(`--theme-${name}`).trim();
}
