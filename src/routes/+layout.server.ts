import type { ServerLoadEvent } from '@sveltejs/kit';
import { toPublicUser } from 'rimecms/server';

// rime's LiveEdit reads `user` from the page data: keep it in what this load returns.
export const load = async ({ locals }: ServerLoadEvent) => {
  return { user: toPublicUser(locals.user) };
};
