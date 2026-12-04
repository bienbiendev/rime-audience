import { audience } from '#lib/index.js';
import { Collection, rime } from '$rime/config';
import { adapterSqlite } from 'rimecms/adapter-sqlite';
import { text, textarea } from 'rimecms/fields';

/** The site's pages: `/about`, `/contact`. The front renders them, the tracker counts them. */
const Pages = Collection.create('pages', {
  access: { read: () => true },
  $url: ({ path }) => `/${path.join('/')}`,
  fields: [text('title').isTitle().required(), textarea('intro')]
});

export default rime({
  $adapter: adapterSqlite('audience.sqlite'),
  collections: [Pages],
  panel: {
    language: 'en',
    css: '/panel/custom.css'
  },
  plugins: [audience({ retention: 90, timeZone: 'Europe/Paris' })]
});
