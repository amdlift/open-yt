import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'static/icons');

const BG = '#0f0f0f';
const RED = '#ff0000';

/**
 * The play glyph is drawn here rather than scaled from favicon.svg so each output can control
 * its own padding: Android masks maskable icons to a circle and only guarantees the middle 80%.
 */
function logoSvg({ size, inset, background }) {
	const glyph = size * (1 - inset * 2);
	const x = (size - glyph) / 2;
	// The wordmark is illegible at icon sizes, so only the play badge is used.
	const w = glyph;
	const h = glyph * (20 / 28);
	const y = (size - h) / 2;

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
	${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}
	<g transform="translate(${x} ${y}) scale(${w / 28} ${h / 20})">
		<path fill="${RED}" d="M27.97 3.12A3.52 3.52 0 0 0 25.45.6C23.22 0 14.28 0 14.28 0S5.35 0 3.12.6A3.52 3.52 0 0 0 .6 3.12C0 5.35 0 10 0 10s0 4.65.6 6.88a3.52 3.52 0 0 0 2.52 2.52c2.23.6 11.16.6 11.16.6s8.94 0 11.17-.6a3.52 3.52 0 0 0 2.52-2.52c.6-2.23.6-6.88.6-6.88s0-4.65-.6-6.88Z"/>
		<path fill="#fff" d="M11.43 14.29 18.85 10l-7.42-4.29v8.58Z"/>
	</g>
</svg>`;
}

const targets = [
	// Transparent background: Android composites these on its own surface.
	{ file: 'icon-192.png', size: 192, inset: 0.14, background: null },
	{ file: 'icon-512.png', size: 512, inset: 0.14, background: null },
	// Maskable art must survive an aggressive crop, hence the deeper inset and solid fill.
	{ file: 'maskable-512.png', size: 512, inset: 0.22, background: BG },
	// iOS ignores transparency and squares the corners itself, so ship it opaque.
	{ file: 'apple-touch-icon.png', size: 180, inset: 0.16, background: BG }
];

await mkdir(outDir, { recursive: true });

for (const target of targets) {
	let pipeline = sharp(Buffer.from(logoSvg(target)));

	// Drop the alpha channel entirely on the opaque variants; iOS in particular renders a
	// transparent apple-touch-icon against black regardless of the page theme.
	if (target.background) pipeline = pipeline.flatten({ background: target.background });

	const png = await pipeline.png({ compressionLevel: 9 }).toBuffer();
	await writeFile(join(outDir, target.file), png);

	const { width, height, hasAlpha } = await sharp(png).metadata();
	console.log(
		`${target.file}  ${width}x${height}  alpha=${hasAlpha}  ${(png.length / 1024).toFixed(1)} kB`
	);
}
