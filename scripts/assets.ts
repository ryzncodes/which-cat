import { copyFileSync, readdirSync } from 'node:fs'
copyFileSync('public/cat.svg', 'dist-edge/cat.svg')
for (const file of readdirSync('dist-edge', { recursive: true, encoding: 'utf8' })) {
  if (!/^(?:cat\.svg|index\.html|assets(?:\/[\w.-]+\.(?:css|woff2|js))?)$/.test(file))
    throw Error('Unexpected deployment asset: ' + file)
}
