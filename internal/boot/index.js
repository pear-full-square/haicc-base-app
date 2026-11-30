// deploy and teardown: the machine level, above the root mrepo (README.md
// beside it).
import { existsSync, readdirSync, statSync, rmSync } from 'bare-fs'
import { join } from 'bare-path'
import { spawn } from 'bare-subprocess'
import { SCRIPTS } from 'mrepo-base-request'
import { sources } from '../sources/index.js'
import { Failure } from '../failure.js'

// haicc boot/deploy: the boot component's bundle, from the sources, run
// with the Bare running this, handed the internal list's folders only (an
// external source is never handed inside); its exit code.
export async function deploy ({ home, work, bare, org, boot, stdio = 'inherit' }) {
  const s = sources(home)
  const bundle = s.find(`${org}/${boot}.bundle`)
  if (!bundle) throw new Failure(`no ${org}/${boot}.bundle in the sources: the platform reads local folders only (haicc sources download ${org}, or haicc sources link <folder>)`, 3)
  const child = spawn(bare, [bundle, `--work=${work}`, ...s.folders().map(f => `--sources=folder:${f}`)], { stdio })
  return new Promise(resolve => child.on('exit', code => resolve(code ?? 1)))
}

// The mrepos of the install: every folder holding a .git under the work
// folder's mrepos/ (each placed by its unique URI, side by side), the root
// last.
function mrepos (work, root) {
  return [...holding(join(work, 'mrepos')).filter(p => p !== root), root]
}
// Every folder holding a .git below one, in name order.
function holding (top) {
  const found = []
  const walk = d => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n)
      let folder = false
      // catch: not there: not a folder
      try { folder = statSync(p).isDirectory() } catch {}
      if (!folder) continue
      if (existsSync(join(p, '.git'))) found.push(p); else walk(p)
    }
  }
  if (existsSync(top)) walk(top)
  return found
}

// haicc boot/teardown: every runtime of the install stopped, then what
// boot/deploy put in place removed; what was done, said ({ message }).
// Idempotent: nothing there (torn down already), a warning, nothing done.
export async function teardown ({ work, root }) {
  if (!existsSync(root)) return { message: `Nothing to tear down at ${work}: no boot mrepo there.`, warning: `no boot mrepo at ${work}: nothing to tear down` }
  // the runtime's library only here: nothing else of the app needs it
  const { stop } = await import('mrepo-base-runtime')
  let runtimes = 0
  for (const dir of mrepos(work, root)) {
    try { if (await stop({ repo: dir })) runtimes++ } catch (err) { throw new Failure(`a runtime under ${work} did not stop`, 1, { cause: err }) }
  }
  // what boot/deploy put in place, and what was made below it, by name:
  // nothing else in the work folder
  for (const n of ['mrepos', 'packages', 'mrepo.json']) rmSync(join(work, n), { recursive: true, force: true })
  // the packages' scripts, placed by the deploys (scripts/<org>/...); the
  // user's, scripts/<name>.haicc, kept
  const scripts = join(work, SCRIPTS)
  if (existsSync(scripts)) for (const n of readdirSync(scripts)) if (statSync(join(scripts, n)).isDirectory()) rmSync(join(scripts, n), { recursive: true, force: true })
  const count = (k, what) => `${k} ${what}${k === 1 ? '' : 's'}`
  return { message: `Torn down the install at ${work}: ${count(runtimes, 'runtime')} stopped; its mrepos, its package store and its packages' scripts removed, yours kept.` }
}

// The machine level's protocols, their actions.
export const MACHINE = { boot: { deploy, teardown } }
