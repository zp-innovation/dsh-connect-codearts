import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zip } from './zip.mjs'

function collectIcons(source, directory) {
  if (directory == null) return []
  if (typeof directory !== 'string' || !directory || isAbsolute(directory) || /[\\:\0]/.test(directory)
    || directory.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('pack.json 的 icons 必须是包内相对目录')
  }
  const root = realpathSync(source)
  const folder = join(root, directory)
  if (!existsSync(folder) || !lstatSync(folder).isDirectory()) throw new Error('图标目录不存在')
  const location = relative(root, realpathSync(folder))
  if (isAbsolute(location) || location.split(/[\\/]/).includes('..')) throw new Error('图标目录不能指向插件目录之外')
  const extensions = new Set(['.png', '.webp', '.jpg', '.jpeg', '.svg'])
  const files = []
  let hasCover = false
  const walk = current => {
    for (const item of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, item.name)
      if (item.isSymbolicLink() || /[\\:\0]/.test(item.name)) throw new Error('图标目录不能包含链接或非法文件名')
      if (item.isDirectory()) walk(path)
      else if (item.isFile() && extensions.has(extname(item.name).toLowerCase())) {
        const size = lstatSync(path).size
        if (size === 0 || size > 2 * 1024 * 1024) throw new Error('图标文件无效：' + item.name)
        files.push([relative(root, path).split('\\').join('/'), readFileSync(path)])
        if (current === folder) hasCover = true
      }
    }
  }
  walk(folder)
  if (!hasCover) throw new Error('图标目录下缺少可显示的图片')
  return files.sort(([a], [b]) => a.localeCompare(b))
}

function collectLicenses(source) {
  const folder = join(source, 'licenses')
  if (!existsSync(folder)) return []
  if (!lstatSync(folder).isDirectory()) throw new Error('许可目录必须是普通目录')
  const files = []
  let total = 0
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    if (!item.isFile() || item.isSymbolicLink() || /[\\:\0]/.test(item.name)
      || !['.txt', '.md', '.json'].includes(extname(item.name).toLowerCase())) throw new Error('许可目录只能包含普通文本文件')
    const path = join(folder, item.name)
    const size = lstatSync(path).size
    total += size
    if (size === 0 || size > 256 * 1024 || total > 2 * 1024 * 1024 || files.length >= 64) throw new Error('许可文件超出限制')
    files.push(['licenses/' + item.name, readFileSync(path)])
  }
  return files.sort(([a], [b]) => a.localeCompare(b))
}

const root = dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'pack.json'), 'utf8'))
const permissions = readFileSync(join(root, 'wasm.json'))
const icons = collectIcons(root, manifest.icons)
const licenses = collectLicenses(root)
const target = 'wasm32-unknown-unknown'
const entry = manifest.entry?.[target]
if (!entry || entry.includes('..') || entry.includes(':') || entry.startsWith('/') || entry.includes('\\')) throw new Error('Wasm 入口路径无效')
if (process.env.AGENT2API_WASM_SIGNING_KEY) throw new Error('自研插件不签名；请清除 AGENT2API_WASM_SIGNING_KEY')
delete manifest.signature
execFileSync('cargo', ['build', '--manifest-path', join(root, 'Cargo.toml'), '--target', target, '--release', '--locked', '--offline'], { cwd: root, stdio: 'inherit' })
const module = readFileSync(join(root, 'target', target, 'release', manifest.id.replaceAll('-', '_') + '.wasm'))
if (!module.subarray(0, 8).equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))) throw new Error('入口不是 Wasm 模块')
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const output = join(root, 'dist')
mkdirSync(output, { recursive: true })
const name = manifest.id + '-' + manifest.version + '-' + target + '.zip'
const file = join(output, name)
const bytes = zip([
  ['pack.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n')],
  ['wasm.json', permissions],
  [entry, module],
  ...icons,
  ...licenses,
])
writeFileSync(file, bytes)
writeFileSync(file + '.sha256', sha256(bytes) + '  ' + name + '\n')
console.log('已构建：' + file + '（' + bytes.length + ' 字节，未签名的本地开发包）')
