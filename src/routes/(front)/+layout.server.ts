import type { LayoutServerLoad } from './$types';

/** Every page, for the navigation: a link between two pages is a client-side navigation. */
export const load: LayoutServerLoad = async ({ locals }) => {
  const pages = await locals.rime.collection('pages').find({ sort: 'createdAt' });
  return { nav: pages.map((page) => ({ title: page.title, path: page._urlPath ?? '' })) };
};
