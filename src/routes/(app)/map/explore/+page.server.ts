import type { SeoData } from '#lib/components/seo/seo-data.js';
import { breadcrumbSchema, jsonLd, webpageSchema } from '#lib/utils/site.js';
import type { PageServerLoad } from './$types';

const title = 'Explore campus | Room TBA';
const description =
	'See what is around at UPLB: landmarks, buildings, dorms, food and offices on the campus map.';
const canonicalPath = '/map/explore';

export const load: PageServerLoad = () => {
	const seo: SeoData = {
		title,
		description,
		canonicalPath,
		structuredData: jsonLd(
			webpageSchema({ title, description, path: canonicalPath }),
			breadcrumbSchema([
				{ name: 'Home', path: '/' },
				{ name: 'Explore', path: canonicalPath }
			])
		)
	};
	return { seo };
};
