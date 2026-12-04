import { request, type APIRequestContext } from '@playwright/test';
import { BASE_URL, EDITOR, EDITOR_STATE, PAGES, STAFF, STAFF_STATE } from './env.js';

type Account = { email: string; password: string };

const context = () =>
  request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { origin: BASE_URL } });

const signIn = (api: APIRequestContext, { email, password }: Account) =>
  api.post('/api/auth/sign-in/email', { data: { email, password } });

const ok = async (what: string, response: Awaited<ReturnType<APIRequestContext['post']>>) => {
  if (!response.ok()) {
    throw new Error(`${what} answered ${response.status()}: ${await response.text()}`);
  }
};

/**
 * Once per run, on the dev database: the suite's own admin, its session saved for the panel tests; a
 * staff member who is not an admin, with its session; the site's pages. Each is made the first time
 * only: a later run finds it there. The database may hold other accounts: the suite never uses them.
 */
export default async function globalSetup() {
  // The admin comes from a dev-only route of the test app, src/routes/e2e/admin
  const api = await context();
  if (!(await signIn(api, STAFF)).ok()) {
    await ok('POST /e2e/admin', await api.post('/e2e/admin', { data: STAFF }));
    await ok('sign-in', await signIn(api, STAFF));
  }
  await api.storageState({ path: STAFF_STATE });

  const editor = await context();
  if (!(await signIn(editor, EDITOR)).ok()) {
    await ok('POST /api/staff', await api.post('/api/staff', { data: EDITOR }));
    await ok('sign-in as the editor', await signIn(editor, EDITOR));
  }
  await editor.storageState({ path: EDITOR_STATE });
  await editor.dispose();

  const { docs } = (await (await api.get('/api/pages')).json()) as { docs: { title: string }[] };
  for (const page of PAGES) {
    if (docs.some((doc) => doc.title === page.title)) continue;
    await ok(`POST /api/pages ${page.title}`, await api.post('/api/pages', { data: page }));
  }

  await api.dispose();
}
