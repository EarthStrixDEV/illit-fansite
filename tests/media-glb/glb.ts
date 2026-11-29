// Builds binary glTF 2.0 files for tests: header, one JSON chunk, nothing else.

type GlbOptions = {
  magic?: number;
  version?: number;
  /** Added to the real total length, so the length field disagrees with the file size. */
  lengthDelta?: number;
  chunkType?: number;
  /** Pad the JSON chunk so the whole file is exactly this many bytes. */
  totalBytes?: number;
};

export function glb(o: GlbOptions = {}): Buffer {
  let json = Buffer.from('{"asset":{"version":"2.0"}}');
  const header = 12 + 8;
  const total = o.totalBytes ?? header + Math.ceil(json.length / 4) * 4;
  // JSON chunks are padded with spaces to a multiple of four bytes.
  json = Buffer.concat([
    json,
    Buffer.alloc(total - header - json.length, 0x20),
  ]);

  const b = Buffer.alloc(total);
  b.writeUInt32LE(o.magic ?? 0x46546c67, 0);
  b.writeUInt32LE(o.version ?? 2, 4);
  b.writeUInt32LE(total + (o.lengthDelta ?? 0), 8);
  b.writeUInt32LE(json.length, 12);
  b.writeUInt32LE(o.chunkType ?? 0x4e4f534a, 16);
  json.copy(b, header);
  return b;
}
