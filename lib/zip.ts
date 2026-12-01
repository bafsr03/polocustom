// A minimal streaming ZIP writer (stored, no compression). Server-only.
// Artwork is already compressed (PNG, JPG, WEBP), so storing is as small as deflating and costs no CPU.
// Entries stream one after another, so a large original never has to sit in memory whole.
import { crc32 } from "node:zlib";

export type ZipEntry = { name: string; open: () => Promise<ReadableStream<Uint8Array> | Uint8Array | null> };

const u16 = (n: number) => [n & 0xff, (n >>> 8) & 0xff];
const u32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

function dosTime(d: Date) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** Streams a ZIP of the entries. Entries whose `open` returns null are skipped. */
export function zipStream(entries: ZipEntry[]): ReadableStream<Uint8Array> {
  const { time, date } = dosTime(new Date());
  const central: number[][] = [];
  let offset = 0;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const push = (bytes: Uint8Array) => {
        controller.enqueue(bytes);
        offset += bytes.length;
      };
      try {
        for (const entry of entries) {
          const body = await entry.open().catch(() => null);
          if (!body) continue;
          const name = new TextEncoder().encode(entry.name);
          const start = offset;
          // Flag 0x08: sizes and CRC follow the data. Flag 0x800: the name is UTF-8 (accents, ñ).
          const flags = 0x08 | 0x800;
          push(new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(flags), ...u16(0), ...u16(time), ...u16(date), ...u32(0), ...u32(0), ...u32(0), ...u16(name.length), ...u16(0)]));
          push(name);

          let crc = 0;
          let size = 0;
          const write = (chunk: Uint8Array) => {
            crc = crc32(chunk, crc);
            size += chunk.length;
            push(chunk);
          };
          if (body instanceof Uint8Array) write(body);
          else for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) write(chunk);

          push(new Uint8Array([...u32(0x08074b50), ...u32(crc), ...u32(size), ...u32(size)]));
          central.push([
            ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(flags), ...u16(0), ...u16(time), ...u16(date),
            ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(start),
            ...name,
          ]);
        }
        const dirStart = offset;
        for (const rec of central) push(new Uint8Array(rec));
        const dirSize = offset - dirStart;
        push(new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(dirSize), ...u32(dirStart), ...u16(0)]));
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}
