import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** The page at this address: `/about` is the page whose `_urlPath` is `about`. */
export const load: PageServerLoad = async ({ locals, params }) => {
  const [page] = await locals.rime.collection('pages').find({
    query: { where: { _urlPath: { equals: params.path } } }
  });
  if (!page) error(404, 'Not found');
  return { page: { title: page.title, intro: page.intro ?? '' } };
};
