# @rimecms/audience

## 0.2.1

### Patch Changes

- Added: an Audience card on the panel dashboard, top left, above the collections. It shows the visits, unique visitors, page views and pages per visit of the last 30 days, each compared with the 30 days before, and how many visitors are here right now; its title leads to the Audience page. `audience({ widget: false })` leaves it out. It needs `rimecms` 1.8.5 or later, where dashboard widgets arrive: update `rimecms` with the plugin.
