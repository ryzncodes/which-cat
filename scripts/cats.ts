// Explicit maintenance step only. Never submit player content to CATAAS.
import data from '../server/cats.json' with { type: 'json' }
import { mkdir, writeFile, access } from 'node:fs/promises'
const tag = process.argv[2]
async function fetchCat(url: string) {
  const res = await fetch('https://cataas.com' + url, { signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw Error('CATAAS returned ' + res.status)
  return res
}
if (tag && tag !== '--restore') {
  const results = (await (
    await fetchCat('/api/cats?tags=' + encodeURIComponent(tag) + '&limit=16')
  ).json()) as { id: string; tags: string[] }[]
  for (const c of results) console.log('https://cataas.com/cat/' + c.id, c.tags.join(', '))
} else {
  await mkdir('public/cats', { recursive: true })
  for (const cat of data) {
    const path = 'public/cats/' + cat.id + '.' + cat.ext
    try {
      await access(path)
    } catch {
      if (!tag) throw Error('Missing ' + path + '. Run npm run cats -- --restore')
      const res = await fetchCat('/cat/' + encodeURIComponent(cat.id) + '?width=' + cat.width)
      if (!res.headers.get('content-type')?.includes(cat.ext === 'jpg' ? 'image/jpeg' : 'image/png'))
        throw Error('Check photo type for ' + cat.id)
      await writeFile(path, new Uint8Array(await res.arrayBuffer()), { flag: 'wx' })
    }
  }
  console.log(data.length + ' local CATAAS photos ready.')
}
