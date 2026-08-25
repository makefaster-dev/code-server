#!/usr/bin/env node
// Generate precompressed siblings (asset.br and asset.gz) for static text
// assets so the server can send them instead of compressing on the fly.
// Compressing at build time allows the maximum compression level, which is far
// too slow to run per-request but significantly shrinks first-load transfer
// size (the main workbench script alone is several MB smaller with brotli at
// quality 11 compared to the on-the-fly quality).
//
// Usage: node precompress-assets.js <dir> [dir...]

const fs = require("fs")
const path = require("path")
const zlib = require("zlib")

const COMPRESSIBLE_EXTENSIONS = new Set([".js", ".css", ".html", ".json", ".svg", ".ttf"])

// Below this size compression savings cannot outweigh the extra files.
const MINIMUM_SIZE_BYTES = 1024

function collect(target, files) {
  const stat = fs.statSync(target)
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(target)) {
      collect(path.join(target, entry), files)
    }
  } else if (COMPRESSIBLE_EXTENSIONS.has(path.extname(target)) && stat.size >= MINIMUM_SIZE_BYTES) {
    files.push({ target, size: stat.size })
  }
  return files
}

function main(roots) {
  if (roots.length === 0) {
    console.error("Usage: node precompress-assets.js <dir> [dir...]")
    process.exit(1)
  }

  const files = []
  for (const root of roots) {
    collect(root, files)
  }

  let compressed = 0
  for (const { target, size } of files) {
    const contents = fs.readFileSync(target)
    const brotli = zlib.brotliCompressSync(contents, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: size,
      },
    })
    if (brotli.length < size) {
      fs.writeFileSync(target + ".br", brotli)
    }
    const gzip = zlib.gzipSync(contents, { level: zlib.constants.Z_BEST_COMPRESSION })
    if (gzip.length < size) {
      fs.writeFileSync(target + ".gz", gzip)
    }
    compressed++
  }

  console.log(`precompressed ${compressed} static assets`)
}

main(process.argv.slice(2))
