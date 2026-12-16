const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const versionAssets = require('../scripts/version-assets.cjs')

test('HTML references the current versions of the game assets', () => {
  const html = readFileSync(require.resolve('../index.html'), 'utf8')
  assert.equal(html, versionAssets(html), 'Refresh asset URLs with node scripts/version-assets.cjs')
})
