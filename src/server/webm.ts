// Browsers record WebM without saying how long it is, and Sign-Speak refuses a clip whose length it can't measure.
// This finds the time of the last frame and writes the length into the file. The pictures are not touched.

const ids = { segment: 0x18538067, info: 0x1549a966, scale: 0x2ad7b1, duration: 0x4489, cluster: 0x1f43b675, time: 0xe7, simpleBlock: 0xa3, group: 0xa0, block: 0xa1 };

type Part = { id: number; at: number; data: number; end: number; open: boolean; sizeLength: number };

function partAt(bytes: Buffer, at: number): Part | null {
  const idLength = at < bytes.length ? Math.clz32(bytes[at]) - 23 : 9;
  if (idLength > 4 || at + idLength >= bytes.length) return null;
  const sizeLength = Math.clz32(bytes[at + idLength]) - 23;
  const data = at + idLength + sizeLength;
  if (sizeLength > 8 || data > bytes.length) return null;
  let size = bytes[at + idLength] & (0xff >> sizeLength);
  let open = size === 0xff >> sizeLength; // all ones means "until the end"
  for (let i = 1; i < sizeLength; i++) {
    const byte = bytes[at + idLength + i];
    open &&= byte === 0xff;
    size = size * 256 + byte;
  }
  return { id: bytes.readUIntBE(at, idLength), at, data, end: open ? bytes.length : data + size, open, sizeLength };
}

const numberIn = (bytes: Buffer, part: Part) => (part.end > part.data && part.end - part.data <= 6 && part.end <= bytes.length ? bytes.readUIntBE(part.data, part.end - part.data) : 0);

// Returns the file with its length written in, and the length in seconds. Seconds is null when it can't be found.
export function withLength(bytes: Buffer): { bytes: Buffer; seconds: number | null } {
  let segment: Part | null = null;
  let info: Part | null = null;
  let scale = 1_000_000; // nanoseconds in one tick
  let written: number | null = null;
  let cluster = 0;
  let last = -1;
  let before = -1;
  for (let at = 0, part = partAt(bytes, 0); part; part = partAt(bytes, at)) {
    at = part.end;
    if (part.id === ids.segment) segment = part;
    if (part.id === ids.info) info = part;
    if (part.id === ids.segment || part.id === ids.info || part.id === ids.cluster || part.id === ids.group) at = part.data; // look inside
    else if (part.id === ids.scale) scale = numberIn(bytes, part) || scale;
    else if (part.id === ids.duration && part.end <= bytes.length) written = part.end - part.data === 4 ? bytes.readFloatBE(part.data) : part.end - part.data === 8 ? bytes.readDoubleBE(part.data) : null;
    else if (part.id === ids.time) cluster = numberIn(bytes, part);
    else if ((part.id === ids.simpleBlock || part.id === ids.block) && part.data + 3 <= bytes.length) {
      const track = Math.clz32(bytes[part.data]) - 23;
      if (part.data + track + 2 > bytes.length) break;
      const time = cluster + bytes.readInt16BE(part.data + track);
      if (time > last) [before, last] = [last, time];
    }
  }
  const seconds = (ticks: number) => (ticks * scale) / 1e9;
  if (written && written > 0) return { bytes, seconds: seconds(Math.max(written, last)) };
  if (!segment || !info || info.open || info.end > bytes.length || last < 0) return { bytes, seconds: null };

  const ticks = last + (before >= 0 ? last - before : 0); // the last picture stays up as long as the one before it
  const length = Buffer.from([0x44, 0x89, 0x88, 0, 0, 0, 0, 0, 0, 0, 0]);
  length.writeDoubleBE(ticks || 1, 3);
  const head = Buffer.alloc(12); // the same heading, with its size in the longest form
  head.writeUInt32BE(ids.info, 0);
  head.writeUInt8(0x01, 4);
  head.writeUIntBE(info.end - info.data + length.length, 6, 6);
  const result = Buffer.concat([bytes.subarray(0, info.at), head, bytes.subarray(info.data, info.end), length, bytes.subarray(info.end)]);
  if (!segment.open) {
    // The outer size has to grow by what was added.
    const size = result.length - bytes.length + (segment.end - segment.data);
    if (segment.sizeLength < 8 && size >= 2 ** (7 * segment.sizeLength) - 1) return { bytes, seconds: seconds(ticks) };
    const mark = segment.data - segment.sizeLength;
    let left = size;
    for (let i = segment.sizeLength - 1; i >= 0; i--, left = Math.floor(left / 256)) result[mark + i] = left % 256;
    result[mark] |= 0x80 >> (segment.sizeLength - 1);
  }
  return { bytes: result, seconds: seconds(ticks) };
}
