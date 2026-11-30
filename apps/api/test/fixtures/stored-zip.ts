// Minimal stored ZIP records for testing type detection without an archive-writing dependency.
export function storedZip(entries: Record<string, string>) {
  const files: Buffer[] = []
  const records: Buffer[] = []
  let offset = 0
  for (const [name, contents] of Object.entries(entries)) {
    const filename = Buffer.from(name)
    const body = Buffer.from(contents)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(body.length, 22)
    local.writeUInt16LE(filename.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(body.length, 24)
    central.writeUInt16LE(filename.length, 28)
    central.writeUInt32LE(offset, 42)
    files.push(local, filename, body)
    records.push(central, filename)
    offset += local.length + filename.length + body.length
  }
  const directory = Buffer.concat(records)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(records.length / 2, 8)
  end.writeUInt16LE(records.length / 2, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...files, directory, end])
}
