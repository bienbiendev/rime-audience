/** What the e2e suite knows of the dev server it runs on. */

/** The dev server's address: the `SITE_URL` of .env.example. */
export const PORT = 5173;
export const BASE_URL = `http://localhost:${PORT}`;

/** The dev database, in storage/sqlite/: the suite shares it with `pnpm dev`. */
export const DATABASE = 'audience.sqlite';

/** The suite's own admin, made by the test app's dev-only `POST /e2e/admin`, and its session. */
export const STAFF = { email: 'staff@audience.test', name: 'Staff', password: 'a&1Aa&1Aa&1A' };
export const STAFF_STATE = 'tests/e2e/.auth/staff.json';

/**
 * A second staff member, who is not an admin, and its session. The role is `staff`: the one rime
 * gives the staff collection beside `admin` when the config names no other.
 */
export const EDITOR = {
  email: 'editor@audience.test',
  name: 'Editor',
  password: 'a&1Aa&1Aa&1A',
  roles: ['staff']
};
export const EDITOR_STATE = 'tests/e2e/.auth/editor.json';

/** A person's browser. Playwright's own says `HeadlessChrome`, which the plugin takes for a robot. */
export const DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** The pages the global setup creates: `/about`, `/contact`, `/blog`. */
export const PAGES = [
  { title: 'About', intro: 'Who we are.' },
  { title: 'Contact', intro: 'Where to find us.' },
  { title: 'Blog', intro: 'What we write.' }
];
