#!/usr/bin/env node
// Guards the plugin card logo: DSH reads package.json "icon" (relative, inside the package,
// PNG/JPEG/WebP/SVG, <= 256 KiB) and turns it into a data URL for the installed-plugin list.
import { readFileSync, statSync, existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep, extname } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '..')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

assert.equal(typeof pkg.icon, 'string', 'package.json must declare a string "icon"')
const icon = pkg.icon
assert.ok(!isAbsolute(icon) && !/^[A-Za-z][A-Za-z\d+.-]*:/u.test(icon), 'icon must be a relative file path')
const target = resolve(root, icon)
assert.ok(!relative(root, target).startsWith('..' + sep) && !relative(root, target).startsWith('..'), 'icon must stay inside the package')
assert.ok(existsSync(target), 'icon file must exist: ' + icon)
assert.ok(statSync(target).isFile(), 'icon must be a regular file')
assert.ok([`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`].includes(extname(target).toLowerCase()), 'icon must be PNG, JPEG, WebP, or SVG')
const bytes = readFileSync(target)
assert.ok(bytes.length <= 256 * 1024, 'icon must stay under 256 KiB')
assert.equal(bytes.subarray(1, 4).toString(), 'PNG', 'manifest icon must be a PNG')
const width = bytes.readUInt32BE(16)
const height = bytes.readUInt32BE(20)
assert.ok(width === height && width >= 64 && width <= 512, `manifest icon must be square 64..512, got ${width}x${height}`)

// The same art is embedded for the settings page header and sidebar slot.
const iconModule = readFileSync(resolve(root, 'src/icon.mjs'), 'utf8')
const match = iconModule.match(/"data:image\/png;base64,([A-Za-z0-9+/=]+)"/)
assert.ok(match, 'src/icon.mjs must export an inline PNG data URL')
const inline = Buffer.from(match[1], 'base64')
assert.equal(inline.subarray(1, 4).toString(), 'PNG', 'inline icon must be a PNG')
assert.ok(inline.readUInt32BE(16) === 256 && inline.readUInt32BE(20) === 256, 'inline icon must be 256x256')

const pluginIcon = readFileSync(resolve(root, 'src/client/PluginIcon.tsx'), 'utf8')
assert.ok(/import \{ ICON \} from '\.\.\/icon\.mjs'/.test(pluginIcon), 'PluginIcon must use the embedded official logo')
assert.ok(/<img/.test(pluginIcon), 'PluginIcon must render an image, not inline markup')

console.log(`icon check passed (${icon}, ${width}x${height}, ${bytes.length} bytes; inline 256x256)`)
