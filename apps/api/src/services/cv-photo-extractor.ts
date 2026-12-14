// ==============================================================================
// SmartMatch Nexus — Standalone CV Portrait Photo Extractor
// Safely extracts an embedded JPEG or PNG portrait photo from a PDF/DOCX buffer
// without modifying cv-parser.ts or requiring external native binaries.
// ==============================================================================

interface ImageDimensions {
  width: number
  height: number
}

function getJpegDimensions(buf: Buffer): ImageDimensions | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++
      continue
    }
    const marker = buf[offset + 1]
    if (marker === 0xc0 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 5)
      const width = buf.readUInt16BE(offset + 7)
      if (width > 0 && height > 0) return { width, height }
      return null
    }
    if (marker === 0xd9 || marker === 0xda) break
    const segLen = buf.readUInt16BE(offset + 2)
    if (segLen < 2) break
    offset += 2 + segLen
  }
  return null
}

function getPngDimensions(buf: Buffer): ImageDimensions | null {
  if (buf.length < 24) return null
  // PNG IHDR starts at byte 16 (width: 4 bytes, height: 4 bytes)
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  if (width > 0 && height > 0) return { width, height }
  return null
}

/**
 * Scans a PDF or DOCX buffer for an embedded JPEG or PNG portrait image.
 * Returns a Data URI (`data:image/jpeg;base64,...` or `data:image/png;base64,...`)
 * if a clean portrait headshot is found.
 */
export function extractPortraitFromCvBuffer(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 2048) return null

  const candidates: Array<{ dataUri: string; score: number }> = []

  // 1. Scan for JPEG streams (FF D8 FF ... FF D9, respecting PDF endstream boundary)
  let searchFrom = 0
  while (searchFrom < buffer.length - 4 && candidates.length < 16) {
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

    if (slice.length < 3072 || slice.length > 450_000) continue
    const dims = getJpegDimensions(slice)
    if (!dims || dims.width < 64 || dims.height < 64 || dims.width > 2200 || dims.height > 2200) continue

    const ratio = dims.width / dims.height
    if (ratio < 0.5 || ratio > 1.45) continue

    const idealDist = Math.abs(ratio - 0.9)
    const sizeBonus = Math.min(20, slice.length / 8000)
    candidates.push({
      dataUri: `data:image/jpeg;base64,${slice.toString('base64')}`,
      score: 100 - idealDist * 60 + sizeBonus,
    })
  }

  // 2. Scan for PNG streams (89 50 4E 47 0D 0A 1A 0A ... IEND)
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const pngEnd = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
  searchFrom = 0
  while (searchFrom < buffer.length - 24 && candidates.length < 18) {
    const start = buffer.indexOf(pngSig, searchFrom)
    if (start === -1) break
    const end = buffer.indexOf(pngEnd, start + 24)
    if (end === -1) break

    const slice = buffer.subarray(start, end + 8)
    searchFrom = end + 8

    if (slice.length < 3072 || slice.length > 450_000) continue
    const dims = getPngDimensions(slice)
    if (!dims || dims.width < 64 || dims.height < 64 || dims.width > 2200 || dims.height > 2200) continue

    const ratio = dims.width / dims.height
    if (ratio < 0.5 || ratio > 1.45) continue

    const idealDist = Math.abs(ratio - 0.85)
    const sizeBonus = Math.min(20, slice.length / 8000)
    candidates.push({
      dataUri: `data:image/png;base64,${slice.toString('base64')}`,
      score: 98 - idealDist * 60 + sizeBonus,
    })
  }

  if (candidates.length === 0) return null
  candidates.sort((a, b) => b.score - a.score)
  return candidates[0]!.dataUri
}
