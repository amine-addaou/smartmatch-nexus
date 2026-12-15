// ==============================================================================
// SmartMatch Nexus — Standalone CV Portrait Photo Extractor (Zero-Native-Deps)
// Accurately extracts a REAL color portrait headshot from PDF (JPEG DCTDecode,
// FlateDecode DeviceRGB/ICCBased, PNG) and DOCX (ZIP word/media/*) buffers.
// Explicitly rejects PDF soft-masks (/SMask), grayscale drop shadows, and icons.
// ==============================================================================

import { deflateSync, inflateRawSync, inflateSync } from 'zlib'

interface JpegInfo {
  width: number
  height: number
  components: number // 1 = Grayscale (SMask/shadow), 3 = YCbCr/RGB color, 4 = CMYK
}

interface PngInfo {
  width: number
  height: number
  bitDepth: number
  colorType: number // 0 = Gray, 2 = RGB, 3 = Indexed, 4 = Gray+Alpha, 6 = RGBA
}

interface PortraitCandidate {
  dataUri: string
  score: number
}

function getJpegInfo(buf: Buffer): JpegInfo | null {
  if (buf.length < 12 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++
      continue
    }
    // Skip fill bytes (FF FF ...)
    while (offset + 1 < buf.length && buf[offset + 1] === 0xff) {
      offset++
    }
    if (offset + 9 >= buf.length) break
    const marker = buf[offset + 1]!
    // SOF0 (Baseline), SOF1 (Extended), SOF2 (Progressive)
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 5)
      const width = buf.readUInt16BE(offset + 7)
      const components = buf[offset + 9]!
      if (width > 0 && height > 0) {
        return { width, height, components }
      }
      return null
    }
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2
      continue
    }
    const segLen = buf.readUInt16BE(offset + 2)
    if (segLen < 2) break
    offset += 2 + segLen
  }
  return null
}

function getPngInfo(buf: Buffer): PngInfo | null {
  if (buf.length < 26) return null
  // Verify IHDR chunk header at bytes 12..15
  if (buf[12] !== 0x49 || buf[13] !== 0x48 || buf[14] !== 0x44 || buf[15] !== 0x52) return null
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  const bitDepth = buf[24]!
  const colorType = buf[25]!
  if (width > 0 && height > 0) {
    return { width, height, bitDepth, colorType }
  }
  return null
}

// CRC32 table for pure-JS PNG encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

/**
 * Encodes raw 8-bit RGB pixel buffer (width * height * 3) into a valid PNG buffer.
 * Automatically downsamples to maxSide=280px for crisp, fast profile avatars.
 */
function encodeRgbToPng(rgb: Buffer, width: number, height: number, maxSide = 280): Buffer {
  let outW = width
  let outH = height
  let pixels = rgb

  if (width > maxSide || height > maxSide) {
    const scale = maxSide / Math.max(width, height)
    outW = Math.max(1, Math.round(width * scale))
    outH = Math.max(1, Math.round(height * scale))
    const resized = Buffer.alloc(outW * outH * 3)
    for (let y = 0; y < outH; y++) {
      const srcY = Math.min(height - 1, Math.floor((y + 0.5) / scale))
      for (let x = 0; x < outW; x++) {
        const srcX = Math.min(width - 1, Math.floor((x + 0.5) / scale))
        const srcIdx = (srcY * width + srcX) * 3
        const dstIdx = (y * outW + x) * 3
        resized[dstIdx] = rgb[srcIdx]!
        resized[dstIdx + 1] = rgb[srcIdx + 1]!
        resized[dstIdx + 2] = rgb[srcIdx + 2]!
      }
    }
    pixels = resized
  }

  // Prepend PNG filter byte (0 = None) to each scanline
  const rowLen = outW * 3
  const rawScanlines = Buffer.alloc(outH * (rowLen + 1))
  for (let y = 0; y < outH; y++) {
    const dstRow = y * (rowLen + 1)
    rawScanlines[dstRow] = 0
    pixels.copy(rawScanlines, dstRow + 1, y * rowLen, (y + 1) * rowLen)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(outW, 0)
  ihdr.writeUInt32BE(outH, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type = Truecolor RGB
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  const idat = deflateSync(rawScanlines, { level: 6 })

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ])
}

/**
 * Unfilters PNG predictor rows (PDF /Predictor 10..15) into raw RGB bytes.
 */
function unfilterPngPredictor(data: Buffer, width: number, height: number, channels: number): Buffer | null {
  const rowBytes = width * channels
  const expected = height * (rowBytes + 1)
  if (data.length < expected) return null

  const out = Buffer.alloc(height * rowBytes)
  const bpp = channels

  for (let y = 0; y < height; y++) {
    const srcOff = y * (rowBytes + 1)
    const filterType = data[srcOff]!
    const dstOff = y * rowBytes

    for (let x = 0; x < rowBytes; x++) {
      const raw = data[srcOff + 1 + x]!
      const left = x >= bpp ? out[dstOff + x - bpp]! : 0
      const up = y > 0 ? out[dstOff - rowBytes + x]! : 0
      const upLeft = y > 0 && x >= bpp ? out[dstOff - rowBytes + x - bpp]! : 0

      let val = raw
      if (filterType === 1) {
        val = (raw + left) & 0xff
      } else if (filterType === 2) {
        val = (raw + up) & 0xff
      } else if (filterType === 3) {
        val = (raw + ((left + up) >> 1)) & 0xff
      } else if (filterType === 4) {
        const p = left + up - upLeft
        const pa = Math.abs(p - left)
        const pb = Math.abs(p - up)
        const pc = Math.abs(p - upLeft)
        const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
        val = (raw + paeth) & 0xff
      }
      out[dstOff + x] = val
    }
  }
  return out
}

/**
 * Evaluates raw RGB pixels to verify this is a real photograph/portrait and NOT
 * a drop-shadow, alpha mask, solid banner, or flat monochrome icon.
 */
function evaluateRgbPhotoQuality(rgb: Buffer, width: number, height: number): { isPhoto: boolean; photoBonus: number } {
  const totalPixels = width * height
  if (totalPixels < 4096 || rgb.length < totalPixels * 3) {
    return { isPhoto: false, photoBonus: 0 }
  }

  const step = Math.max(1, Math.floor(totalPixels / 1500))
  let sampled = 0
  let chromaPixels = 0
  let skinTonePixels = 0
  let extremeBW = 0
  let sumLuma = 0
  let sumLumaSq = 0
  const quantizedColors = new Set<number>()

  for (let i = 0; i < totalPixels; i += step) {
    const idx = i * 3
    const r = rgb[idx]!
    const g = rgb[idx + 1]!
    const b = rgb[idx + 2]!
    sampled++

    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    const diff = maxC - minC

    if (diff >= 14) chromaPixels++
    if ((r <= 12 && g <= 12 && b <= 12) || (r >= 244 && g >= 244 && b >= 244)) {
      extremeBW++
    }

    // Broad human skin-tone range across diverse complexions
    if (r > 60 && g > 35 && b > 20 && r > g && r > b && (r - b) >= 12 && (r - g) <= 95) {
      skinTonePixels++
    }

    const luma = 0.299 * r + 0.587 * g + 0.114 * b
    sumLuma += luma
    sumLumaSq += luma * luma

    // 4-bit per channel color quantization (max 4096 buckets)
    const bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    quantizedColors.add(bucket)
  }

  if (sampled === 0) return { isPhoto: false, photoBonus: 0 }

  const meanLuma = sumLuma / sampled
  const variance = Math.max(0, sumLumaSq / sampled - meanLuma * meanLuma)
  const stdDev = Math.sqrt(variance)
  const chromaRatio = chromaPixels / sampled
  const skinRatio = skinTonePixels / sampled
  const extremeBWRatio = extremeBW / sampled

  // Reject masks / drop-shadows / flat logos / pure B&W graphics
  if (chromaRatio < 0.08) return { isPhoto: false, photoBonus: 0 }
  if (quantizedColors.size < 22) return { isPhoto: false, photoBonus: 0 }
  if (stdDev < 18) return { isPhoto: false, photoBonus: 0 }
  if (extremeBWRatio > 0.82) return { isPhoto: false, photoBonus: 0 }

  const photoBonus =
    Math.min(25, quantizedColors.size / 6) +
    Math.min(20, skinRatio * 90) +
    Math.min(12, chromaRatio * 20)

  return { isPhoto: true, photoBonus }
}

/**
 * Inspects the PDF object dictionary immediately preceding a stream start.
 */
function inspectPdfDictBeforeStream(buffer: Buffer, streamOffset: number): {
  isMaskOrGray: boolean
  hasSMask: boolean
} {
  const dictStart = Math.max(0, streamOffset - 600)
  const header = buffer.subarray(dictStart, streamOffset).toString('latin1')
  const isMaskOrGray =
    /\/ImageMask\s+true/i.test(header) ||
    /\/ColorSpace\s*\/DeviceGray/i.test(header) ||
    /\/ColorSpace\s*\[\s*\/CalGray/i.test(header)
  const hasSMask = /\/SMask\s+\d+\s+\d+\s+R/i.test(header)
  return { isMaskOrGray, hasSMask }
}

/**
 * Extracts embedded JPEG/PNG portraits from a DOCX (ZIP archive) buffer.
 */
function extractFromDocxZip(buffer: Buffer, candidates: PortraitCandidate[]): void {
  // ZIP local file header signature: 50 4B 03 04
  if (buffer.length < 30 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    return
  }

  let offset = 0
  while (offset + 30 < buffer.length && candidates.length < 16) {
    if (
      buffer[offset] !== 0x50 ||
      buffer[offset + 1] !== 0x4b ||
      buffer[offset + 2] !== 0x03 ||
      buffer[offset + 3] !== 0x04
    ) {
      const next = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), offset + 1)
      if (next === -1) break
      offset = next
      continue
    }

    const compression = buffer.readUInt16LE(offset + 8)
    const compSize = buffer.readUInt32LE(offset + 18)
    const nameLen = buffer.readUInt16LE(offset + 26)
    const extraLen = buffer.readUInt16LE(offset + 28)
    const nameStart = offset + 30
    const dataStart = nameStart + nameLen + extraLen
    if (dataStart > buffer.length) break

    const fileName = buffer.subarray(nameStart, nameStart + nameLen).toString('utf8')
    const dataEnd = compSize > 0 ? Math.min(buffer.length, dataStart + compSize) : dataStart

    if (/^word\/media\/.+\.(jpe?g|png)$/i.test(fileName) && compSize > 2048 && compSize < 900_000) {
      try {
        const rawSlice = buffer.subarray(dataStart, dataEnd)
        const fileData = compression === 8 ? inflateRawSync(rawSlice) : compression === 0 ? rawSlice : null
        if (fileData && fileData.length >= 2048 && fileData.length <= 650_000) {
          if (/\.jpe?g$/i.test(fileName)) {
            const info = getJpegInfo(fileData)
            if (info && info.components >= 3 && info.width >= 72 && info.height >= 72 && info.width <= 2400 && info.height <= 2400) {
              const ratio = info.width / info.height
              if (ratio >= 0.55 && ratio <= 1.45) {
                candidates.push({
                  dataUri: `data:image/jpeg;base64,${fileData.toString('base64')}`,
                  score: 120 - Math.abs(ratio - 0.85) * 55 + Math.min(20, fileData.length / 10000),
                })
              }
            }
          } else if (/\.png$/i.test(fileName)) {
            const info = getPngInfo(fileData)
            if (info && (info.colorType === 2 || info.colorType === 6) && info.width >= 72 && info.height >= 72 && info.width <= 2400 && info.height <= 2400) {
              const ratio = info.width / info.height
              if (ratio >= 0.55 && ratio <= 1.45) {
                candidates.push({
                  dataUri: `data:image/png;base64,${fileData.toString('base64')}`,
                  score: 115 - Math.abs(ratio - 0.85) * 55 + Math.min(20, fileData.length / 10000),
                })
              }
            }
          }
        }
      } catch {
        // Ignore corrupted zip entry
      }
    }

    offset = Math.max(offset + 4, dataEnd)
  }
}

/**
 * Extracts FlateDecode RGB XObject images from a PDF buffer (used by Canva, Figma,
 * Chrome Print-to-PDF, Word PDF export, and Overleaf).
 */
function extractPdfFlateRgbImages(buffer: Buffer, candidates: PortraitCandidate[]): void {
  const isPdf = buffer.subarray(0, 16).toString('latin1').includes('%PDF')
  if (!isPdf) return

  const streamMarker = Buffer.from('stream')
  const endStreamMarker = Buffer.from('endstream')
  let pos = 0

  while (pos < buffer.length - 32 && candidates.length < 20) {
    const sIdx = buffer.indexOf(streamMarker, pos)
    if (sIdx === -1) break

    // Ensure it's the PDF keyword 'stream' (not 'endstream')
    if (sIdx >= 3 && buffer.subarray(sIdx - 3, sIdx).toString('latin1') === 'end') {
      pos = sIdx + 6
      continue
    }

    const dictStart = Math.max(0, sIdx - 650)
    const dict = buffer.subarray(dictStart, sIdx).toString('latin1')
    pos = sIdx + 6

    // Must be an Image XObject with FlateDecode (not DCTDecode, not ImageMask, not DeviceGray)
    if (!/\/Subtype\s*\/Image\b/i.test(dict)) continue
    if (!/\/Filter\s*(\[\s*)?\/FlateDecode\b/i.test(dict)) continue
    if (/\/DCTDecode\b|\/JPXDecode\b|\/CCITTFaxDecode\b/i.test(dict)) continue
    if (/\/ImageMask\s+true/i.test(dict)) continue
    if (/\/ColorSpace\s*\/DeviceGray\b|\/ColorSpace\s*\/Indexed\b|\/ColorSpace\s*\[\s*\/Indexed\b|\/ColorSpace\s*\[\s*\/CalGray\b/i.test(dict)) {
      continue
    }

    const wMatch = dict.match(/\/Width\s+(\d+)/)
    const hMatch = dict.match(/\/Height\s+(\d+)/)
    if (!wMatch || !hMatch) continue

    const width = Number(wMatch[1])
    const height = Number(hMatch[1])
    if (width < 72 || height < 72 || width > 2200 || height > 2200) continue

    const ratio = width / height
    if (ratio < 0.55 || ratio > 1.45) continue

    const bpcMatch = dict.match(/\/BitsPerComponent\s+(\d+)/)
    const bpc = bpcMatch ? Number(bpcMatch[1]) : 8
    if (bpc !== 8) continue

    // Find start of stream bytes (skip \r\n or \n after 'stream')
    let dataStart = sIdx + 6
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2
    else if (buffer[dataStart] === 0x0a) dataStart += 1
    else continue

    const eIdx = buffer.indexOf(endStreamMarker, dataStart)
    if (eIdx === -1 || eIdx <= dataStart) continue
    pos = eIdx + 9

    const compressedLen = eIdx - dataStart
    if (compressedLen < 1500 || compressedLen > 2_500_000) continue

    // Trim trailing newline before endstream
    let dataEnd = eIdx
    while (dataEnd > dataStart && (buffer[dataEnd - 1] === 0x0a || buffer[dataEnd - 1] === 0x0d)) {
      dataEnd--
    }

    try {
      const inflated = inflateSync(buffer.subarray(dataStart, dataEnd))
      const expectedRgb = width * height * 3
      const expectedPngPred = height * (width * 3 + 1)

      let rgb: Buffer | null = null
      if (inflated.length === expectedRgb) {
        rgb = inflated
      } else if (inflated.length === expectedPngPred && /\/Predictor\s+1[0-5]\b/.test(dict)) {
        rgb = unfilterPngPredictor(inflated, width, height, 3)
      }

      if (!rgb) continue

      const quality = evaluateRgbPhotoQuality(rgb, width, height)
      if (!quality.isPhoto) continue

      const pngBuf = encodeRgbToPng(rgb, width, height, 280)
      if (pngBuf.length > 320_000) continue

      const hasSMask = /\/SMask\s+\d+\s+\d+\s+R/i.test(dict)
      const idealDist = Math.abs(ratio - 0.88)
      const score = 105 - idealDist * 55 + quality.photoBonus + (hasSMask ? 25 : 0)

      candidates.push({
        dataUri: `data:image/png;base64,${pngBuf.toString('base64')}`,
        score,
      })
    } catch {
      // Skip non-standard or corrupted Flate streams
    }
  }
}

/**
 * Scans a PDF or DOCX buffer for an embedded color portrait headshot.
 * Returns a Data URI (`data:image/jpeg;base64,...` or `data:image/png;base64,...`)
 * if a real color portrait photo is found; returns `null` if only masks/icons exist.
 */
export function extractPortraitFromCvBuffer(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 2048) return null

  const candidates: PortraitCandidate[] = []

  // 0. DOCX ZIP archive extraction (word/media/image*)
  extractFromDocxZip(buffer, candidates)

  // 1. Scan for embedded color JPEG streams (FF D8 FF ... FF D9)
  let searchFrom = 0
  while (searchFrom < buffer.length - 12 && candidates.length < 18) {
    const start = buffer.indexOf(Buffer.from([0xff, 0xd8, 0xff]), searchFrom)
    if (start === -1) break
    const endStreamIdx = buffer.indexOf(Buffer.from('endstream'), start + 4)
    const end =
      endStreamIdx !== -1
        ? buffer.lastIndexOf(Buffer.from([0xff, 0xd9]), endStreamIdx)
        : buffer.indexOf(Buffer.from([0xff, 0xd9]), start + 4)
    if (end === -1 || end <= start) {
      searchFrom = start + 3
      continue
    }

    const slice = buffer.subarray(start, end + 2)
    searchFrom = end + 2

    if (slice.length < 3072 || slice.length > 650_000) continue

    // Check JPEG SOF header: MUST be color (3+ components), NEVER 1-channel grayscale/SMask!
    const info = getJpegInfo(slice)
    if (!info || info.components < 3) continue
    if (info.width < 72 || info.height < 72 || info.width > 2400 || info.height > 2400) continue

    // Check surrounding PDF XObject dictionary for /ImageMask or /DeviceGray
    const pdfMeta = inspectPdfDictBeforeStream(buffer, start)
    if (pdfMeta.isMaskOrGray) continue

    const ratio = info.width / info.height
    if (ratio < 0.55 || ratio > 1.45) continue

    const idealDist = Math.abs(ratio - 0.88)
    const sizeBonus = Math.min(20, slice.length / 8000)
    const smaskBonus = pdfMeta.hasSMask ? 25 : 0
    candidates.push({
      dataUri: `data:image/jpeg;base64,${slice.toString('base64')}`,
      score: 115 - idealDist * 55 + sizeBonus + smaskBonus,
    })
  }

  // 2. Scan for PDF FlateDecode RGB XObjects (Canva / Figma / Word / Chrome PDFs)
  extractPdfFlateRgbImages(buffer, candidates)

  // 3. Scan for embedded truecolor PNG streams (89 50 4E 47 0D 0A 1A 0A ... IEND)
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const pngEnd = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
  searchFrom = 0
  while (searchFrom < buffer.length - 26 && candidates.length < 22) {
    const start = buffer.indexOf(pngSig, searchFrom)
    if (start === -1) break
    const end = buffer.indexOf(pngEnd, start + 24)
    if (end === -1) break

    const slice = buffer.subarray(start, end + 8)
    searchFrom = end + 8

    if (slice.length < 3072 || slice.length > 550_000) continue
    const info = getPngInfo(slice)
    // Reject grayscale (0) and grayscale+alpha (4) masks; require RGB (2) or RGBA (6)
    if (!info || (info.colorType !== 2 && info.colorType !== 6)) continue
    if (info.width < 72 || info.height < 72 || info.width > 2400 || info.height > 2400) continue

    const ratio = info.width / info.height
    if (ratio < 0.55 || ratio > 1.45) continue

    const idealDist = Math.abs(ratio - 0.88)
    const sizeBonus = Math.min(20, slice.length / 8000)
    candidates.push({
      dataUri: `data:image/png;base64,${slice.toString('base64')}`,
      score: 100 - idealDist * 55 + sizeBonus,
    })
  }

  if (candidates.length === 0) return null
  candidates.sort((a, b) => b.score - a.score)
  return candidates[0]!.dataUri
}
