/// <reference path="../globals.d.ts" />

// Verify single-file zero-import global IntelliSense mode works with full type checking.
const globalUser = card({
  name: 'Users',
  kind: 'PG · TABLE',
  tone: 'blue',
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
  },
})

const globalOrder = card({
  name: 'Orders',
  kind: 'PG · TABLE',
  tone: 'indigo',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(globalUser.id),
  },
})

step('① Create Order', globalUser.to('https', globalOrder, 'Place order'))

export {}
