/** Keep the active destination consistent across the top bar and phone tabs. */
export function activeDestination(routeId: string | null) {
	if (routeId?.startsWith('/(app)/map/planner')) return 'Planner';
	if (routeId === '/(app)/map/today' || routeId === '/(app)/map/final-exams') return 'Today';
	return 'Map';
}
