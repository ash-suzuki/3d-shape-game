// Run "node scripts/version-assets.cjs" after changing any linked static file.
// Only changed files need a fresh URL. Serving index.html requires no build.
const { createHash } = require('node:crypto')
const { readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')

const root = resolve(__dirname, '..')
const index = resolve(root, 'index.html')

function versionAssets(html) {
  return html.replace(/\b(src|href)="([\w./-]+\.(?:css|js|svg))(?:\?v=[\da-f]+)?"/g,
    (_, attr, file) => {
      const content = readFileSync(resolve(root, file))
      const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
      return `${attr}="${file}?v=${hash}"`
    })
}

if (require.main === module) {
  const html = readFileSync(index, 'utf8')
  const updated = versionAssets(html)
  if (updated !== html) writeFileSync(index, updated)
}

module.exports = versionAssets
