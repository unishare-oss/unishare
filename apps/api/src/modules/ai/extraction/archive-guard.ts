import { readZipDirectory, readZipEntry } from './zip-directory'

const MAX_ARCHIVE_INFLATED_BYTES = 100 * 1024 * 1024
const MAX_ARCHIVE_ENTRIES = 2_000

/** Checks central directory declarations and actual inflated bytes before a parser sees a ZIP. */
export function assertSafeZipArchive(buffer: Buffer): void {
  const entries = readZipDirectory(buffer)
  if (entries.length > MAX_ARCHIVE_ENTRIES) throw new Error('ZIP archive has too many entries')
  const declaredTotal = entries.reduce((total, entry) => total + entry.uncompressedSize, 0)
  if (declaredTotal > MAX_ARCHIVE_INFLATED_BYTES) {
    throw new Error('ZIP archive exceeds the inflated size limit')
  }
  let actualTotal = 0
  for (const entry of entries) {
    const output = readZipEntry(buffer, entry, MAX_ARCHIVE_INFLATED_BYTES - actualTotal + 1)
    actualTotal += output.length
    if (actualTotal > MAX_ARCHIVE_INFLATED_BYTES) {
      throw new Error('ZIP archive exceeds the inflated size limit')
    }
  }
}
