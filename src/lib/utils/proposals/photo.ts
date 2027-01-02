import type { SuggestTarget } from '#lib/utils/quick-suggest.js';
import { submitEntityProposal } from './client.js';

type Proposal = Omit<Parameters<typeof submitEntityProposal>[0], 'patch'>;

/** Where a photo waits until an editor approves it, by what it shows. */
const FOLDERS: Partial<Record<SuggestTarget['entityType'], string>> = {
	building: 'buildings',
	dorm: 'dorms',
	room: 'rooms'
};

/** Uploads a photo, then files the suggestion that puts it on the place. */
export async function sendPhoto(
	proposal: Proposal & { entityType: SuggestTarget['entityType'] },
	photo: File
): Promise<{ ok: boolean; error?: string }> {
	const form = new FormData();
	form.set('file', photo);
	form.set('prefix', `${FOLDERS[proposal.entityType] ?? 'buildings'}/${proposal.entityId}`);
	const res = await fetch('/api/uploads/suggestion-photo', {
		method: 'POST',
		credentials: 'same-origin',
		body: form
	});
	const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
	if (!res.ok || !data.url) {
		return {
			ok: false,
			error:
				res.status === 503
					? 'Photos can’t be sent right now. Try again another day.'
					: (data.error ?? 'Couldn’t send the photo. Try again.')
		};
	}
	return submitEntityProposal({ ...proposal, patch: { imageUrl: data.url } });
}
