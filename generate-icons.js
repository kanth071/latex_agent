const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Create PNG buffer without external dependencies
function createPng(width, height, r, g, b) {
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    // IHDR chunk
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // color type (RGB)
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace

    function makeChunk(type, data) {
        const len = data.length;
        const buf = Buffer.alloc(4 + 4 + len + 4);
        buf.writeUInt32BE(len, 0);
        buf.write(type, 4);
        data.copy(buf, 8);
        const crc = crc32(buf.subarray(4, 8 + len));
        buf.writeUInt32BE(crc, 8 + len);
        return buf;
    }

    // CRC32 table
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c;
    }
    function crc32(buf) {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) {
            c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        }
        return (c ^ 0xffffffff) >>> 0;
    }

    // Scanlines (filter byte 0 + RGB for each pixel)
    const scanlineLen = 1 + width * 3;
    const rawData = Buffer.alloc(height * scanlineLen);

    for (let y = 0; y < height; y++) {
        const offset = y * scanlineLen;
        rawData[offset] = 0; // Filter: None
        for (let x = 0; x < width; x++) {
            const pxOffset = offset + 1 + x * 3;
            // Draw a rounded gradient or stylized letter border
            const isBorder = (x < 2 || x >= width - 2 || y < 2 || y >= height - 2);
            if (isBorder) {
                rawData[pxOffset] = Math.min(255, r + 40);
                rawData[pxOffset + 1] = Math.min(255, g + 40);
                rawData[pxOffset + 2] = Math.min(255, b + 40);
            } else {
                rawData[pxOffset] = r;
                rawData[pxOffset + 1] = g;
                rawData[pxOffset + 2] = b;
            }
        }
    }

    const compressed = zlib.deflateSync(rawData);
    const ihdrChunk = makeChunk('IHDR', ihdr);
    const idatChunk = makeChunk('IDAT', compressed);
    const iendChunk = makeChunk('IEND', Buffer.alloc(0));

    return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
}

// Deep purple/indigo academic color: rgb(79, 70, 229)
fs.writeFileSync(path.join(iconsDir, 'icon16.png'), createPng(16, 16, 79, 70, 229));
fs.writeFileSync(path.join(iconsDir, 'icon32.png'), createPng(32, 32, 79, 70, 229));
fs.writeFileSync(path.join(iconsDir, 'icon48.png'), createPng(48, 48, 79, 70, 229));
fs.writeFileSync(path.join(iconsDir, 'icon128.png'), createPng(128, 128, 79, 70, 229));

console.log('PNG icons created successfully in icons/');
