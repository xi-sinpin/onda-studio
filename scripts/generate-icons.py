import os
import struct
import zlib


def write_png(path: str, size: int) -> None:
    w = h = size
    raw = bytearray()
    rx = size * 0.22
    # Waveform bars normalized (x_center, half_height)
    bars = [
        (0.20, 0.08),
        (0.35, 0.19),
        (0.50, 0.30),
        (0.65, 0.19),
        (0.80, 0.08),
    ]
    bar_hw = 0.044

    for y in range(h):
        raw.append(0)  # filter byte None
        ny = (y + 0.5) / h
        for x in range(w):
            nx = (x + 0.5) / w
            # Rounded square mask
            dx = max(0.0, abs(nx - 0.5) - (0.5 - rx / size))
            dy = max(0.0, abs(ny - 0.5) - (0.5 - rx / size))
            dist = (dx * dx + dy * dy) ** 0.5
            r_norm = rx / size
            if dist > r_norm:
                raw.extend((0, 0, 0, 0))
                continue
            alpha = 255 if dist <= r_norm - 1.0 / size else int(255 * max(0.0, (r_norm - dist) * size))

            # Background orange-tangerine vertical gradient
            t = ny
            br = int(255 * (1.0 - t) + 214 * t)
            bg = int(156 * (1.0 - t) + 74 * t)
            bb = int(58 * (1.0 - t) + 6 * t)

            # Check subtle dark rounded border inside
            if dist > r_norm - 0.035 or min(nx, 1 - nx, ny, 1 - ny) < 0.025:
                br = int(br * 0.35)
                bg = int(bg * 0.32)
                bb = int(bb * 0.30)

            # Check waveform bars (crisp dark studio mark)
            in_bar = False
            for bx, bh in bars:
                if abs(nx - bx) <= bar_hw and abs(ny - 0.5) <= bh:
                    in_bar = True
                    break
                # Rounded end caps
                if abs(nx - bx) <= bar_hw:
                    cap_y = 0.5 - bh if ny < 0.5 else 0.5 + bh
                    if ((nx - bx) ** 2 + (ny - cap_y) ** 2) ** 0.5 <= bar_hw:
                        in_bar = True
                        break

            if in_bar:
                raw.extend((22, 16, 12, alpha))
            else:
                raw.extend((br, bg, bb, alpha))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(png)


def write_ico_from_png(png_path: str, ico_path: str) -> None:
    with open(png_path, 'rb') as f:
        png_bytes = f.read()
    # Single 256x256 PNG-backed Windows ICO header (width/height byte 0 means 256)
    header = struct.pack('<HHH', 0, 1, 1)
    entry = struct.pack('<BBBBHHII', 0, 0, 0, 0, 1, 32, len(png_bytes), 22)
    os.makedirs(os.path.dirname(ico_path), exist_ok=True)
    with open(ico_path, 'wb') as f:
        f.write(header + entry + png_bytes)


if __name__ == '__main__':
    write_png('build/icon.png', 512)
    write_png('build/icon-256.png', 256)
    write_ico_from_png('build/icon-256.png', 'build/icon.ico')
    write_png('public/icons/icon-192.png', 192)
    write_png('public/icons/icon-512.png', 512)
    print('ICONS_GENERATED_OK')
