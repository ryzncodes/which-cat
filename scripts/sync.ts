// Refresh approved metadata only. A new upload must be reviewed before it is playable.
import { writeFile, rename } from 'node:fs/promises'
import data from '../server/cats.json' with { type: 'json' }
const groups = [...new Set(data.map((c) => c.group))]
let matched = 0
for (const group of groups) {
  const url = new URL('https://cataas.com/api/cats')
  url.searchParams.set('tags', group)
  url.searchParams.set('limit', '32')
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error('CATAAS status ' + response.status + '; using existing snapshot')
  const list = (await response.json()) as { id: string; tags: string[] }[]
  for (const c of data.filter((x) => x.group === group)) {
    const updated = list.find((x) => x.id === c.id)
    if (
      !updated ||
      !Array.isArray(updated.tags) ||
      !group.split(',').every((x) => updated.tags.includes(x))
    )
      continue
    // Do not show unreviewed user-generated tag text in a workshop.
    const tags = updated.tags.filter((t) => c.tags.includes(t))
    c.tags = tags
    matched++
  }
}
if (!matched) throw Error('No matches. Check catalog format before refreshing.')
await writeFile('server/cats.json.tmp', JSON.stringify(data, null, 2) + '\n')
await rename('server/cats.json.tmp', 'server/cats.json')
console.log(
  'Verified ' +
    matched +
    ' of ' +
    data.length +
    ' cached records against CATAAS. Kept existing records for unavailable IDs.',
)
