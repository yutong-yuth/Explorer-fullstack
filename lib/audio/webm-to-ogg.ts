/**
 * Re-packs an Opus recording from WebM (what Chrome and Edge's MediaRecorder make) into Ogg,
 * the format Telegram uses for voice messages. The audio itself is copied, not re-encoded,
 * so it's instant and lossless.
 */

const ID = {
  EBML: 0x1a45dfa3,
  Segment: 0x18538067,
  Cluster: 0x1f43b675,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  BlockGroup: 0xa0,
  CodecID: 0x86,
  CodecPrivate: 0x63a2,
  Channels: 0x9f,
  Audio: 0xe1,
  SimpleBlock: 0xa3,
  Block: 0xa1,
};
/** Containers we step into instead of over (Chrome writes Segment and Cluster with unknown size). */
const CONTAINERS = new Set([ID.Segment, ID.Cluster, ID.Tracks, ID.TrackEntry, ID.BlockGroup, ID.Audio]);

function readId(bytes: Uint8Array, pos: number) {
  const first = bytes[pos];
  const length = first >= 0x80 ? 1 : first >= 0x40 ? 2 : first >= 0x20 ? 3 : first >= 0x10 ? 4 : 0;
  if (!length) throw new Error("Not a WebM file.");
  let id = 0;
  for (let i = 0; i < length; i++) id = id * 256 + bytes[pos + i];
  return { id, length };
}

function readSize(bytes: Uint8Array, pos: number) {
  const first = bytes[pos];
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++;
  if (length > 8) throw new Error("Broken WebM size.");
  let value = first & (0xff >> length);
  let allOnes = value === 0xff >> length;
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[pos + i];
    if (bytes[pos + i] !== 0xff) allOnes = false;
  }
  return { size: allOnes ? -1 : value, length };
}

/** Samples (at 48 kHz) in one Opus packet, from its first byte (RFC 6716 §3.1). */
function opusSamples(packet: Uint8Array) {
  if (!packet.length) return 0;
  const toc = packet[0];
  const config = toc >> 3;
  const frameMs =
    config < 12 ? [10, 20, 40, 60][config % 4] : config < 16 ? [10, 20][config % 2] : [2.5, 5, 10, 20][config % 4];
  const code = toc & 3;
  const frames = code === 0 ? 1 : code === 3 ? (packet[1] ?? 0) & 0x3f : 2;
  return frames * frameMs * 48;
}

/** Pulls the Opus header and packets out of a WebM file. */
function demux(bytes: Uint8Array) {
  let head: Uint8Array | null = null;
  let channels = 1;
  let codec = "";
  const packets: Uint8Array[] = [];
  let pos = 0;
  while (pos < bytes.length - 2) {
    const { id, length: idLength } = readId(bytes, pos);
    const { size, length: sizeLength } = readSize(bytes, pos + idLength);
    const start = pos + idLength + sizeLength;
    if (CONTAINERS.has(id)) {
      pos = start; // step inside
      continue;
    }
    if (size < 0) throw new Error("Unexpected WebM layout.");
    const end = Math.min(start + size, bytes.length);
    const data = bytes.subarray(start, end);
    if (id === ID.CodecID) codec = new TextDecoder().decode(data);
    else if (id === ID.CodecPrivate) head = data.slice();
    else if (id === ID.Channels) channels = data[0] || 1;
    else if (id === ID.SimpleBlock || id === ID.Block) {
      const track = readSize(data, 0);
      const flags = data[track.length + 2];
      if ((flags & 0x06) !== 0) throw new Error("Laced WebM audio isn't supported.");
      packets.push(data.slice(track.length + 3));
    }
    pos = end;
  }
  if (codec && codec !== "A_OPUS") throw new Error(`Expected Opus audio, got ${codec}.`);
  if (!packets.length) throw new Error("The recording is empty.");
  return { head, channels, packets };
}

/* ------------------------------------------------------------------ Ogg */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    table[i] = r >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  return crc;
}

function oggPage(packets: Uint8Array[], granule: number, serial: number, sequence: number, flags: number) {
  const segments: number[] = [];
  for (const packet of packets) {
    let left = packet.length;
    while (left >= 255) {
      segments.push(255);
      left -= 255;
    }
    segments.push(left); // a final value under 255 ends the packet (0 if it was an exact multiple)
  }
  const bodyLength = packets.reduce((sum, packet) => sum + packet.length, 0);
  const page = new Uint8Array(27 + segments.length + bodyLength);
  const view = new DataView(page.buffer);
  page.set([0x4f, 0x67, 0x67, 0x53]); // "OggS"
  page[4] = 0;
  page[5] = flags;
  view.setUint32(6, granule % 0x100000000, true);
  view.setUint32(10, Math.floor(granule / 0x100000000), true);
  view.setUint32(14, serial, true);
  view.setUint32(18, sequence, true);
  page[26] = segments.length;
  page.set(segments, 27);
  let offset = 27 + segments.length;
  for (const packet of packets) {
    page.set(packet, offset);
    offset += packet.length;
  }
  view.setUint32(22, crc32(page), true);
  return page;
}

function opusHead(channels: number) {
  const head = new Uint8Array(19);
  const view = new DataView(head.buffer);
  head.set(new TextEncoder().encode("OpusHead"));
  head[8] = 1;
  head[9] = channels;
  view.setUint16(10, 312, true); // the usual encoder delay
  view.setUint32(12, 48_000, true);
  return head;
}

function opusTags() {
  const vendor = new TextEncoder().encode("Explore");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  const view = new DataView(tags.buffer);
  tags.set(new TextEncoder().encode("OpusTags"));
  view.setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  return tags;
}

/** WebM/Opus bytes → Ogg/Opus bytes, plus the audio's length in seconds. */
export function webmOpusToOgg(webm: Uint8Array): { ogg: Uint8Array<ArrayBuffer>; duration: number } {
  const { head: codecPrivate, channels, packets } = demux(webm);
  const head = codecPrivate && new TextDecoder().decode(codecPrivate.subarray(0, 8)) === "OpusHead" ? codecPrivate : opusHead(channels);
  const preSkip = new DataView(head.buffer, head.byteOffset).getUint16(10, true);

  const serial = (Math.random() * 0xffffffff) >>> 0;
  const pages: Uint8Array[] = [oggPage([head], 0, serial, 0, 0x02), oggPage([opusTags()], 0, serial, 1, 0)];

  let granule = 0;
  let sequence = 2;
  let batch: Uint8Array[] = [];
  let batchSegments = 0;
  packets.forEach((packet, index) => {
    const segments = Math.floor(packet.length / 255) + 1;
    if (batch.length && batchSegments + segments > 255) {
      pages.push(oggPage(batch, granule, serial, sequence++, 0));
      batch = [];
      batchSegments = 0;
    }
    batch.push(packet);
    batchSegments += segments;
    granule += opusSamples(packet);
    if (index === packets.length - 1) pages.push(oggPage(batch, granule, serial, sequence++, 0x04));
  });

  const ogg = new Uint8Array(pages.reduce((sum, page) => sum + page.length, 0));
  let offset = 0;
  for (const page of pages) {
    ogg.set(page, offset);
    offset += page.length;
  }
  return { ogg, duration: Math.max(0, granule - preSkip) / 48_000 };
}
