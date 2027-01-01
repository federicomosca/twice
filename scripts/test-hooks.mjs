/**
 * Lets `node --test` load app modules written for Vite: imports without an
 * extension resolve to `.ts`, `?url` assets to their file path and `?raw` ones to
 * their text.
 */
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?url')) {
      const { url } = nextResolve(specifier.slice(0, -'?url'.length), context)
      return { url: `${url}?url`, format: 'module', shortCircuit: true }
    }
    if (specifier.endsWith('?raw')) {
      return { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true }
    }
    if (specifier.startsWith('.') && context.parentURL) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL)
      if (existsSync(candidate)) {
        // A test that starts the app again (`?launch=2`) has its own copy of the vault.
        const launch = new URL(context.parentURL).search
        if (launch && /\/src\/(vault|db)\//.test(candidate.pathname)) candidate.search = launch
        return nextResolve(candidate.href, context)
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?url')) {
      const path = fileURLToPath(url.slice(0, -'?url'.length))
      return {
        format: 'module',
        source: `export default ${JSON.stringify(path)}`,
        shortCircuit: true,
      }
    }
    if (url.endsWith('?raw')) {
      const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
      return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
