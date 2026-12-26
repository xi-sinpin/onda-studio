import { Mp3Encoder } from '@breezystack/lamejs';

export interface WaveformPeaks {
  min: Float32Array;
  max: Float32Array;
  buckets: number;
}

class AudioBufferRegistryImpl {
  private buffers = new Map<string, AudioBuffer>();
  private peaksCache = new Map<string, WaveformPeaks>();
  private reversedCache = new Map<string, AudioBuffer>();

  set(id: string, buffer: AudioBuffer): void {
    this.buffers.set(id, buffer);
    this.peaksCache.delete(id);
    this.reversedCache.delete(id);
  }

  get(id: string): AudioBuffer | undefined {
    return this.buffers.get(id);
  }

  has(id: string): boolean {
    return this.buffers.has(id);
  }

  delete(id: string): void {
    this.buffers.delete(id);
    this.peaksCache.delete(id);
    this.reversedCache.delete(id);
  }

  entries(): [string, AudioBuffer][] {
    return Array.from(this.buffers.entries());
  }

  getReversed(ctx: BaseAudioContext, id: string): AudioBuffer | undefined {
    const cached = this.reversedCache.get(id);
    if (cached) return cached;
    const src = this.buffers.get(id);
    if (!src) return undefined;
    const rev = createReversedBuffer(ctx, src);
    this.reversedCache.set(id, rev);
    return rev;
  }

  getPeaks(id: string, buckets = 512): WaveformPeaks | null {
    const key = `${id}:${buckets}`;
    const cached = this.peaksCache.get(key);
    if (cached) return cached;
    const buf = this.buffers.get(id);
    if (!buf) return null;

    const min = new Float32Array(buckets);
    const max = new Float32Array(buckets);
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
    const blockSize = Math.max(1, Math.floor(buf.length / buckets));

    for (let i = 0; i < buckets; i++) {
      const start = i * blockSize;
      const end = Math.min(buf.length, start + blockSize);
      let lo = 1;
      let hi = -1;
      const stride = Math.max(1, Math.floor((end - start) / 64));
      for (let j = start; j < end; j += stride) {
        const s = 0.5 * (ch0[j] + ch1[j]);
        if (s < lo) lo = s;
        if (s > hi) hi = s;
      }
      if (lo > hi) {
        lo = 0;
        hi = 0;
      }
      min[i] = lo;
      max[i] = hi;
    }

    const peaks: WaveformPeaks = { min, max, buckets };
    this.peaksCache.set(key, peaks);
    return peaks;
  }
}

export const audioBufferRegistry = new AudioBufferRegistryImpl();

export async function decodeAudioFile(
  ctx: BaseAudioContext,
  arrayBuffer: ArrayBuffer
): Promise<AudioBuffer> {
  // Clone buffer so browsers can't detach caller's copy
  return ctx.decodeAudioData(arrayBuffer.slice(0));
}

export function createReversedBuffer(ctx: BaseAudioContext, src: AudioBuffer): AudioBuffer {
  const out = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const srcData = src.getChannelData(ch);
    const outData = out.getChannelData(ch);
    for (let i = 0, j = src.length - 1; i < src.length; i++, j--) {
      outData[i] = srcData[j];
    }
  }
  return out;
}

export function createNormalizedBuffer(
  ctx: BaseAudioContext,
  src: AudioBuffer,
  targetPeak = 0.96
): AudioBuffer {
  let maxAbs = 0;
  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const d = src.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  const gain = maxAbs > 1e-5 ? targetPeak / maxAbs : 1;
  const out = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const srcData = src.getChannelData(ch);
    const outData = out.getChannelData(ch);
    for (let i = 0; i < src.length; i++) {
      outData[i] = Math.max(-1, Math.min(1, srcData[i] * gain));
    }
  }
  return out;
}

export function encodeWav(audioBuffer: AudioBuffer, bitDepth: 16 | 24 = 16): Uint8Array {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numFrames; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const s = Math.max(-1, Math.min(1, channels[ch][i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
  } else {
    for (let i = 0; i < numFrames; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const s = Math.max(-1, Math.min(1, channels[ch][i]));
        const val = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
        view.setUint8(offset, val & 0xff);
        view.setUint8(offset + 1, (val >> 8) & 0xff);
        view.setUint8(offset + 2, (val >> 16) & 0xff);
        offset += 3;
      }
    }
  }

  return new Uint8Array(buffer);
}

export function encodeMp3(audioBuffer: AudioBuffer, kbps: 192 | 320 = 192): Uint8Array {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const encoder = new Mp3Encoder(numChannels, sampleRate, kbps);

  const leftF32 = audioBuffer.getChannelData(0);
  const rightF32 = numChannels > 1 ? audioBuffer.getChannelData(1) : leftF32;

  const toInt16 = (arr: Float32Array, start: number, len: number): Int16Array => {
    const out = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, arr[start + i]));
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    }
    return out;
  };

  const blockSize = 1152;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < leftF32.length; i += blockSize) {
    const len = Math.min(blockSize, leftF32.length - i);
    const l = toInt16(leftF32, i, len);
    const buf =
      numChannels > 1
        ? encoder.encodeBuffer(l, toInt16(rightF32, i, len))
        : encoder.encodeBuffer(l);
    if (buf.length > 0) {
      const copy = new Uint8Array(buf.length);
      copy.set(buf);
      chunks.push(copy);
      totalBytes += copy.length;
    }
  }

  const end = encoder.flush();
  if (end.length > 0) {
    const copy = new Uint8Array(end.length);
    copy.set(end);
    chunks.push(copy);
    totalBytes += copy.length;
  }

  const merged = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return merged;
}

// CRC32 + minimal uncompressed ZIP (STORE) builder for multi-stem export
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const textEncoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const file of files) {
    const nameBytes = textEncoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    // Local file header (30 + nameBytes.length)
    const lh = new ArrayBuffer(30 + nameBytes.length);
    const lhv = new DataView(lh);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true);
    lhv.setUint16(6, 0, true);
    lhv.setUint16(8, 0, true); // STORE
    lhv.setUint16(10, 0, true);
    lhv.setUint16(12, 0, true);
    lhv.setUint32(14, crc, true);
    lhv.setUint32(18, size, true);
    lhv.setUint32(22, size, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true);
    const lhArr = new Uint8Array(lh);
    lhArr.set(nameBytes, 30);

    localParts.push(lhArr, file.data);

    // Central directory header (46 + nameBytes.length)
    const ch = new ArrayBuffer(46 + nameBytes.length);
    const chv = new DataView(ch);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true);
    chv.setUint16(6, 20, true);
    chv.setUint16(8, 0, true);
    chv.setUint16(10, 0, true);
    chv.setUint16(12, 0, true);
    chv.setUint16(14, 0, true);
    chv.setUint32(16, crc, true);
    chv.setUint32(20, size, true);
    chv.setUint32(24, size, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint16(30, 0, true);
    chv.setUint16(32, 0, true);
    chv.setUint16(34, 0, true);
    chv.setUint16(36, 0, true);
    chv.setUint32(38, 0, true);
    chv.setUint32(42, localOffset, true);
    const chArr = new Uint8Array(ch);
    chArr.set(nameBytes, 46);
    centralParts.push(chArr);

    localOffset += lhArr.length + size;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const end = new ArrayBuffer(22);
  const endv = new DataView(end);
  endv.setUint32(0, 0x06054b50, true);
  endv.setUint16(4, 0, true);
  endv.setUint16(6, 0, true);
  endv.setUint16(8, files.length, true);
  endv.setUint16(10, files.length, true);
  endv.setUint32(12, centralSize, true);
  endv.setUint32(16, localOffset, true);
  endv.setUint16(20, 0, true);
  const endArr = new Uint8Array(end);

  const totalSize = localOffset + centralSize + endArr.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    output.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    output.set(p, pos);
    pos += p.length;
  }
  output.set(endArr, pos);
  return output;
}

export function triggerDownload(data: Uint8Array | Blob, filename: string, mimeType?: string): void {
  const blob =
    data instanceof Blob
      ? data
      : new Blob([data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer], {
          type: mimeType || 'application/octet-stream',
        });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}
