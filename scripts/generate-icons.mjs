import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');
const svgSource = fs.readFileSync(path.join(publicDir, 'icon.svg'), 'utf8');

// Full-bleed variant (no rounded corner transparency) for maskable & Apple touch icons
const fullBleedSvg = svgSource.replace(
  '<rect x="0" y="0" width="512" height="512" rx="112" ry="112" />',
  '<rect x="0" y="0" width="512" height="512" rx="0" ry="0" />'
).replace(
  '<rect x="8" y="8" width="496" height="496" rx="104" ry="104" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="4" />',
  ''
);

function renderPng(svg, size, outName) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
  });
  const pngData = resvg.render();
  const buffer = pngData.asPng();
  fs.writeFileSync(path.join(publicDir, outName), buffer);
  console.log(`Generated ${outName} (${size}x${size}, ${buffer.length} bytes)`);
}

renderPng(svgSource, 192, 'icon-192.png');
renderPng(fullBleedSvg, 512, 'icon-512.png');
renderPng(fullBleedSvg, 180, 'apple-touch-icon.png');
