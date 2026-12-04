import { dev } from '$app/env';
import { error, json, type RequestHandler } from '@sveltejs/kit';

/**
 * Dev only, for the e2e suite: makes the suite's own admin the way rime's `POST /api/init` makes
 * the first one, whoever is already in the database. The suite signs in as that admin, so it runs
 * beside the accounts of whoever uses this test app.
 */
export const POST: RequestHandler = async (event) => {
  if (!dev) error(404);
  const { email, name, password } = (await event.request.json()) as Record<string, string>;
  // rime's own flag for its init: the sign-up below makes an admin of the staff collection
  event.locals.isInit = true;
  await event.locals.rime.auth.api.signUpEmail({ body: { email, name, password, type: 'staff' } });
  return json({ created: true });
};
