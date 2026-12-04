import { createClient } from '@libsql/client';
import { expect, type Page } from '@playwright/test';
import path from 'node:path';
import { DATABASE } from './env.js';

/** The dev database, read straight from the file the dev server writes to. */
const db = createClient({ url: `file:${path.resolve('storage/sqlite', DATABASE)}` });

export type Pageview = {
  page: string;
  device: string;
  referrer: string;
  visitor: string;
  session: string;
};

/** Every stored page view, oldest first. */
export const pageviews = async (): Promise<Pageview[]> => {
  const result = await db.execute(
    'SELECT page, device, referrer, visitor, session FROM pageviews ORDER BY created_at, rowid'
  );
  return result.rows.map((row) => ({ ...row }) as unknown as Pageview);
};

/** No page view left: each test starts from an empty `pageviews` table. */
export const resetPageviews = () => db.execute('DELETE FROM pageviews');

/**
 * Writes one page view straight into the database, at the moment given. The row is the one rime
 * writes: a random id, and the two dates in milliseconds. A visitor or a session left out is a new
 * one.
 */
export const insertRow = (row: {
  page: string;
  createdAt: Date;
  device?: string;
  referrer?: string;
  visitor?: string;
  session?: string;
}): Promise<unknown> =>
  db.execute({
    sql: `INSERT INTO pageviews
			(id, page, device, referrer, visitor, session, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      crypto.randomUUID(),
      row.page,
      row.device ?? 'desktop',
      row.referrer ?? '',
      row.visitor ?? crypto.randomUUID(),
      row.session ?? crypto.randomUUID(),
      row.createdAt.getTime(),
      row.createdAt.getTime()
    ]
  });

/** The page is hydrated: the tracker listens from here on. The demo layout marks it. */
export const hydrated = (page: Page) => expect(page.locator('html[data-hydrated]')).toBeAttached();

/** Waits for the tracker's request and answers its status. */
export const nextHit = (page: Page) =>
  page
    .waitForResponse((response) => response.url().endsWith('/api/audience/hit'))
    .then((response) => response.status());

/** A first gesture on the page: a scroll, as a visitor's wheel makes it. */
export const scroll = (page: Page) => page.mouse.wheel(0, 600);

/** No cookie at all: a request context made inside a staff block would otherwise inherit its session. */
export const ANONYMOUS = { cookies: [], origins: [] };
