// Draws the app icons with no image libraries: a tiny rasteriser plus a PNG encoder.
// Run: npm run icons   (writes apps/web/static/icons/*.png)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web', 'static', 'icons');

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Ink theme: the 2x2 logo mark (ink, red / outline, ink) on paper.
const BG = hex('#f3efe4');
const INK = hex('#121212');
const RED = hex('#b3122b');
const HALF = 0.15; // half the side of each square
const LINE = 0.035; // outline thickness
const SQUARES = [
	[0.33, 0.33, INK, false],
	[0.67, 0.33, RED, false],
	[0.33, 0.67, INK, true],
	[0.67, 0.67, INK, false]
];

function inRoundedSquare(u, v, r) {
	const dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0);
	const dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0);
	return dx * dx + dy * dy <= r * r;
}

function shade(u, v, fullBleed) {
	if (!fullBleed && !inRoundedSquare(u, v, 0.12)) return [0, 0, 0, 0];
	// Maskable icons are cropped by the OS: keep the artwork inside the central safe zone.
	const scale = fullBleed ? 0.72 : 0.86;
	const x = (u - 0.5) / scale + 0.5;
	const y = (v - 0.5) / scale + 0.5;
	for (const [cx, cy, color, outline] of SQUARES) {
		const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
		if (d <= HALF && (!outline || d >= HALF - LINE)) return [...color, 255];
	}
	return [...BG, 255];
}

function render(size, fullBleed) {
	const S = 4; // 4x4 supersampling for smooth edges
	const px = Buffer.alloc(size * size * 4);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const acc = [0, 0, 0, 0];
			for (let sy = 0; sy < S; sy++) {
				for (let sx = 0; sx < S; sx++) {
					const c = shade((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size, fullBleed);
					// premultiply so transparent samples don't darken edges
					acc[0] += c[0] * c[3];
					acc[1] += c[1] * c[3];
					acc[2] += c[2] * c[3];
					acc[3] += c[3];
				}
			}
			const i = (y * size + x) * 4;
			const a = acc[3];
			px[i] = a ? Math.round(acc[0] / a) : 0;
			px[i + 1] = a ? Math.round(acc[1] / a) : 0;
			px[i + 2] = a ? Math.round(acc[2] / a) : 0;
			px[i + 3] = Math.round(a / (S * S));
		}
	}
	return px;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
const crc32 = (buf) => {
	let c = 0xffffffff;
	for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};

function chunk(type, data) {
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([len, body, crc]);
}

function png(size, rgba) {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(size, 0);
	ihdr.writeUInt32BE(size, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // RGBA
	const raw = Buffer.alloc((size * 4 + 1) * size);
	for (let y = 0; y < size; y++) {
		raw[y * (size * 4 + 1)] = 0; // filter: none
		rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
	}
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(raw, { level: 9 })),
		chunk('IEND', Buffer.alloc(0))
	]);
}

mkdirSync(outDir, { recursive: true });
const icons = [
	['icon-192.png', 192, false],
	['icon-512.png', 512, false],
	['maskable-512.png', 512, true],
	['apple-touch-icon.png', 180, true] // iOS rounds the corners itself
];
for (const [name, size, fullBleed] of icons) {
	writeFileSync(join(outDir, name), png(size, render(size, fullBleed)));
	console.log(`wrote ${name}`);
}

// The same mark as a vector, for the README.
const svgHex = (rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
const u = (n) => +(n * 100).toFixed(2); // unit square -> 0..100 viewBox
const SCALE = 0.86;
const at = (c) => (c - 0.5) * SCALE + 0.5;
const side = 2 * HALF * SCALE;
const stroke = LINE * SCALE;
const marks = SQUARES.map(([cx, cy, color, outline]) => {
	const x = at(cx) - HALF * SCALE;
	const y = at(cy) - HALF * SCALE;
	return outline
		? `<rect x="${u(x + stroke / 2)}" y="${u(y + stroke / 2)}" width="${u(side - stroke)}" height="${u(side - stroke)}" fill="none" stroke="${svgHex(color)}" stroke-width="${u(stroke)}"/>`
		: `<rect x="${u(x)}" y="${u(y)}" width="${u(side)}" height="${u(side)}" fill="${svgHex(color)}"/>`;
});
const svg = [
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">',
	`<rect width="100" height="100" rx="12" fill="${svgHex(BG)}"/>`,
	...marks,
	'</svg>',
	''
].join('\n');
const docsDir = join(outDir, '..', '..', '..', '..', 'docs');
mkdirSync(docsDir, { recursive: true });
writeFileSync(join(docsDir, 'logo.svg'), svg);
console.log('wrote docs/logo.svg');
