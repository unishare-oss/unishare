import { inflateRawSync } from 'node:zlib'

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

export function readZipDirectory(buffer: Buffer): ZipEntry[] {
  const end = findEndRecord(buffer)
  if (end < 0) throw new Error('Invalid ZIP archive')
  const entries = buffer.readUInt16LE(end + 10)
  const size = buffer.readUInt32LE(end + 12)
  let offset = buffer.readUInt32LE(end + 16)
  if (offset + size > end) throw new Error('Invalid ZIP archive')
  const result: ZipEntry[] = []
  for (let index = 0; index < entries; index++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid ZIP archive')
    }
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    result.push({
      method: buffer.readUInt16LE(offset + 10),
      compressedSize: buffer.readUInt32LE(offset + 20),
      uncompressedSize: buffer.readUInt32LE(offset + 24),
      name: buffer.subarray(offset + 46, offset + 46 + nameLength).toString(),
      localHeaderOffset: buffer.readUInt32LE(offset + 42),
    })
    offset += 46 + nameLength + extraLength + commentLength
  }
  if (offset > buffer.length || offset < buffer.readUInt32LE(end + 16) + size) {
    throw new Error('Invalid ZIP archive')
  }
  return result
}

export function readZipEntry(buffer: Buffer, entry: ZipEntry, maxOutputLength: number): Buffer {
  const header = entry.localHeaderOffset
  if (header + 30 > buffer.length || buffer.readUInt32LE(header) !== 0x04034b50) {
    throw new Error('Invalid ZIP archive')
  }
  const nameLength = buffer.readUInt16LE(header + 26)
  const extraLength = buffer.readUInt16LE(header + 28)
  const start = header + 30 + nameLength + extraLength
  const end = start + entry.compressedSize
  if (end > buffer.length) throw new Error('Invalid ZIP archive')
  let output: Buffer
  if (entry.method === 0) output = buffer.subarray(start, end)
  else if (entry.method === 8) {
    output = inflateRawSync(buffer.subarray(start, end), { maxOutputLength })
  } else throw new Error('Unsupported ZIP compression method')
  if (output.length > maxOutputLength || output.length !== entry.uncompressedSize) {
    throw new Error('Invalid ZIP entry size')
  }
  return output
}

function findEndRecord(buffer: Buffer): number {
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65_557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) return i
  }
  return -1
}
