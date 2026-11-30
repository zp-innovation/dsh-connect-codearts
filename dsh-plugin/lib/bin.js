#!/usr/bin/env node

// src/bin.ts
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
var here = dirname(fileURLToPath(import.meta.url));
var root = resolve(here, "..");
var script = resolve(root, "scripts/test.mjs");
var result = spawnSync(process.execPath, [script, ...process.argv.slice(2)], { stdio: "inherit", cwd: root });
process.exit(result.status ?? 1);
