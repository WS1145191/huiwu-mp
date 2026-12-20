/**
 * 轻量二维码编码器（字节模式，EC Level L），输出模块矩阵供 canvas 绘制。
 * 算法来源：Kazuhiko Arase 的 QRCode for JavaScript（MIT License），
 * 为小程序端去掉 CommonJS 依赖后精简改写。
 */

// 纠错等级 L 的分组表（type: [块数, 每块总码字, 每块数据码字, ...]）
const RS_BLOCK_TABLE = {
  1: [1, 26, 19],
  2: [1, 44, 34],
  3: [1, 70, 55],
  4: [1, 100, 80],
  5: [1, 134, 108],
  6: [2, 86, 68],
  7: [2, 98, 78],
  8: [2, 121, 97],
  9: [2, 146, 116],
  10: [2, 86, 68, 2, 87, 69],
  11: [4, 101, 81],
  12: [2, 116, 92, 2, 117, 93],
  13: [4, 133, 107],
  14: [3, 145, 115, 1, 146, 116],
  15: [5, 109, 87, 1, 110, 88]
}

function getRSBlocks(type) {
  const row = RS_BLOCK_TABLE[type]
  const blocks = []
  for (let i = 0; i < row.length; i += 3) {
    const count = row[i]
    const totalCount = row[i + 1]
    const dataCount = row[i + 2]
    for (let c = 0; c < count; c++) blocks.push({ totalCount, dataCount })
  }
  return blocks
}

function getLostPoint(m) {
  const n = m.length
  let lost = 0
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let same = 0
      const dark = m[r][c]
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr
          const cc = c + dc
          if (rr >= 0 && rr < n && cc >= 0 && cc < n && m[rr][cc] === dark) same++
        }
      }
      if (same > 5) lost += 3 + same - 5
    }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      let cnt = 0
      if (m[r][c]) cnt++
      if (m[r + 1][c]) cnt++
      if (m[r][c + 1]) cnt++
      if (m[r + 1][c + 1]) cnt++
      if (cnt === 0 || cnt === 4) lost += 3
    }
  }
  let darkCount = 0
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) darkCount++
  const ratio = Math.abs((100 * darkCount) / (n * n) - 50) / 5
  lost += ratio * 10
  return lost
}

function utf8Bytes(str) {
  const out = []
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i)
    if (code < 0x80) out.push(code)
    else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return out
}

function makeData(type, bytes) {
  const rs = getRSBlocks(type)
  let totalDataCount = 0
  for (const b of rs) totalDataCount += b.dataCount
  const bits = []
  const put = (num, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((num >>> i) & 1)
  }
  put(4, 4) // byte mode
  put(bytes.length, type < 10 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  for (let i = 0; i < 4 && bits.length < totalDataCount * 8; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  const data = []
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]
    data.push(v)
  }
  const pad = [0xec, 0x11]
  let p = 0
  while (data.length < totalDataCount) {
    data.push(pad[p % 2])
    p++
  }
  return data
}

// GF(256) tables（EXP 扩成 512 长，乘法下标最大到 508）
const EXP = new Array(512)
const LOG = new Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x
  LOG[x] = i
  x <<= 1
  if (x & 0x100) x ^= 0x11d
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]

function rsMultiply(a, b) {
  if (a === 0 || b === 0) return 0
  return EXP[LOG[a] + LOG[b]]
}

function rsGenerator(ec) {
  let g = [1]
  for (let i = 0; i < ec; i++) {
    const next = new Array(g.length + 1).fill(0)
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j]
      next[j + 1] ^= rsMultiply(g[j], EXP[i])
    }
    g = next
  }
  return g
}

function rsRemainder(data, gen, ec) {
  const rem = new Array(ec).fill(0)
  for (const b of data) {
    const factor = b ^ rem[0]
    rem.shift()
    rem.push(0)
    for (let i = 0; i < ec; i++) rem[i] ^= rsMultiply(gen[i + 1], factor)
  }
  return rem
}

function createCodewords(type, bytes) {
  const rs = getRSBlocks(type)
  const ec = rs[0].totalCount - rs[0].dataCount
  const data = makeData(type, bytes)
  let offset = 0
  const dataBlocks = []
  const ecBlocks = []
  const gen = rsGenerator(ec)
  for (const b of rs) {
    const d = data.slice(offset, offset + b.dataCount)
    offset += b.dataCount
    dataBlocks.push(d)
    ecBlocks.push(rsRemainder(d, gen, ec))
  }
  const out = []
  const maxData = Math.max.apply(null, dataBlocks.map((b) => b.length))
  for (let i = 0; i < maxData; i++) for (const b of dataBlocks) if (i < b.length) out.push(b[i])
  for (let i = 0; i < ec; i++) for (const b of ecBlocks) out.push(b[i])
  return out
}

function getBCHTypeInfo(data) {
  let d = data << 10
  while (getBCHDigit(d) - getBCHDigit(0x537) >= 0) d ^= 0x537 << (getBCHDigit(d) - getBCHDigit(0x537))
  return ((data << 10) | d) ^ 0x5412
}

function getBCHDigit(data) {
  let digit = 0
  while (data !== 0) {
    digit++
    data >>>= 1
  }
  return digit
}

function patternPosition(type) {
  const table = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42],
    9: [6, 26, 46], 10: [6, 28, 50], 11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66], 15: [6, 26, 48, 70]
  }
  return table[type] || []
}

function getMask(maskPattern, i, j) {
  switch (maskPattern) {
    case 0: return (i + j) % 2 === 0
    case 1: return i % 2 === 0
    case 2: return j % 3 === 0
    case 3: return (i + j) % 3 === 0
    case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0
    case 5: return ((i * j) % 2) + ((i * j) % 3) === 0
    case 6: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0
    case 7: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0
  }
  return false
}

function buildMatrix(type, codewords, maskPattern) {
  const n = type * 4 + 17
  const modules = []
  for (let r = 0; r < n; r++) modules.push(new Array(n).fill(null))

  const setupProbe = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (row + r < 0 || row + r >= n || col + c < 0 || col + c >= n) continue
        const dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        modules[row + r][col + c] = dark
      }
    }
  }
  setupProbe(0, 0)
  setupProbe(n - 7, 0)
  setupProbe(0, n - 7)

  const pos = patternPosition(type)
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const row = pos[i]
      const col = pos[j]
      if (modules[row][col] !== null) continue
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          modules[row + r][col + c] = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0)
        }
      }
    }
  }

  for (let r = 8; r < n - 8; r++) if (modules[r][6] === null) modules[r][6] = r % 2 === 0
  for (let c = 8; c < n - 8; c++) if (modules[6][c] === null) modules[6][c] = c % 2 === 0

  // format info (EC level L => 01)
  const bits = getBCHTypeInfo((1 << 3) | maskPattern)
  for (let v = 0; v < 15; v++) {
    const mod = ((bits >> v) & 1) === 1
    if (v < 6) modules[v][8] = mod
    else if (v < 8) modules[v + 1][8] = mod
    else modules[n - 15 + v][8] = mod
  }
  for (let h = 0; h < 15; h++) {
    const mod = ((bits >> h) & 1) === 1
    if (h < 8) modules[8][n - h - 1] = mod
    else if (h < 9) modules[8][15 - h - 1 + 1] = mod
    else modules[8][15 - h - 1] = mod
  }
  modules[n - 8][8] = true

  // version info for type >= 7
  if (type >= 7) {
    let d = type << 12
    while (getBCHDigit(d) - getBCHDigit(0x1f25) >= 0) d ^= 0x1f25 << (getBCHDigit(d) - getBCHDigit(0x1f25))
    const vbits = (type << 12) | d
    for (let i = 0; i < 18; i++) {
      const mod = ((vbits >> i) & 1) === 1
      modules[Math.floor(i / 3)][(i % 3) + n - 8 - 3] = mod
      modules[(i % 3) + n - 8 - 3][Math.floor(i / 3)] = mod
    }
  }

  // map data
  let inc = -1
  let row = n - 1
  let bitIndex = 7
  let byteIndex = 0
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--
    while (true) {
      for (let c = 0; c < 2; c++) {
        if (modules[row][col - c] === null) {
          let dark = false
          if (byteIndex < codewords.length) dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1
          if (getMask(maskPattern, row, col - c)) dark = !dark
          modules[row][col - c] = dark
          bitIndex--
          if (bitIndex === -1) {
            byteIndex++
            bitIndex = 7
          }
        }
      }
      row += inc
      if (row < 0 || row >= n) {
        row -= inc
        inc = -inc
        break
      }
    }
  }
  return modules
}

export function encodeQR(text) {
  const bytes = utf8Bytes(String(text))
  let type = 1
  for (; type <= 15; type++) {
    let capacity = 0
    for (const b of getRSBlocks(type)) capacity += b.dataCount
    const need = 4 + (type < 10 ? 8 : 16) + bytes.length * 8
    if (need <= capacity * 8) break
  }
  if (type > 15) throw new Error('二维码内容过长')
  const codewords = createCodewords(type, bytes)
  let bestMask = 0
  let minLost = 0
  let best = null
  for (let m = 0; m < 8; m++) {
    const mat = buildMatrix(type, codewords, m)
    const lost = getLostPoint(mat)
    if (m === 0 || lost < minLost) {
      minLost = lost
      bestMask = m
      best = mat
    }
  }
  return { size: best.length, modules: best, mask: bestMask }
}

export function drawQR(ctx, text, pxSize, color = '#1F2A24') {
  const { modules } = encodeQR(text)
  const n = modules.length
  const quiet = 2
  const total = n + quiet * 2
  const cell = pxSize / total
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, pxSize, pxSize)
  ctx.fillStyle = color
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) {
        ctx.fillRect(Math.floor((c + quiet) * cell), Math.floor((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell))
      }
    }
  }
}
