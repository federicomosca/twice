/**
 * Writes CHANGELOG.md from src/changelog.json, the one place where the release
 * notes are written, in both languages. Run it with `npm run changelog`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const KINDS = { feature: 'New', improvement: 'Improved', fix: 'Fixed' }

export function changelogText() {
  const releases = JSON.parse(readFileSync(file('src/changelog.json'), 'utf8'))
  const intro = `# Changelog

All notable changes to TWICE, newest first. Made from \`src/changelog.json\` with
\`npm run changelog\`: change them there.
`
  const text = releases.map(({ version, date, en, items }) => {
    const changes = items.map((item) => `- **${KINDS[item.kind]}** ${item.en}`)
    return `\n## ${version} — ${date}\n\n${en}\n\n${changes.join('\n')}\n`
  })
  return intro + text.join('')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(file('CHANGELOG.md'), changelogText())
}
