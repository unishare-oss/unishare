import { assertSafeZipArchive } from './archive-guard'
import { deflateRawSync } from 'node:zlib'

function makeZip(contents: Buffer, declaredSize = contents.length): Buffer {
  const name = Buffer.from('word/document.xml')
  const compressed = deflateRawSync(contents)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(compressed.length, 18)
  local.writeUInt32LE(declaredSize, 22)
  local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(compressed.length, 20)
  central.writeUInt32LE(declaredSize, 24)
  central.writeUInt16LE(name.length, 28)
  const directory = Buffer.concat([central, name])
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(local.length + name.length + compressed.length, 16)
  return Buffer.concat([local, name, compressed, directory, end])
}

describe('assertSafeZipArchive', () => {
  it('rejects malformed zip data before document extraction', () => {
    expect(() => assertSafeZipArchive(Buffer.from('PK\x03\x04broken'))).toThrow(
      'Invalid ZIP archive',
    )
  })

  it('rejects an archive whose central directory declares too much inflated data', () => {
    expect(() =>
      assertSafeZipArchive(makeZip(Buffer.from('tiny'), 100 * 1024 * 1024 + 1)),
    ).toThrow()
  })

  it('stops an archive whose declared size is small but whose real inflated size exceeds the cap', () => {
    const overLimit = Buffer.alloc(100 * 1024 * 1024 + 1, 65)
    expect(() => assertSafeZipArchive(makeZip(overLimit, 10))).toThrow()
  })
})
