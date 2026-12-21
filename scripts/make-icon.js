'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const pngToIcoModule = require('png-to-ico');
const pngToIco = pngToIcoModule.default || pngToIcoModule;

const root = path.resolve(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const buildDir = path.join(root, 'build');
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(buildDir, { recursive: true });

const iconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="86" y1="36" x2="438" y2="484" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#76E1FF"/>
      <stop offset="0.46" stop-color="#0A84FF"/>
      <stop offset="1" stop-color="#5E5CE6"/>
    </linearGradient>
    <linearGradient id="gloss" x1="256" y1="20" x2="256" y2="300" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.42" r="0.52">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="drop" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0A3FA8" flood-opacity="0.32"/>
    </filter>
    <clipPath id="squircle">
      <path d="M256 20C388 20 492 124 492 256C492 388 388 492 256 492C124 492 20 388 20 256C20 124 124 20 256 20Z"/>
    </clipPath>
  </defs>

  <g filter="url(#drop)">
    <path d="M256 20C388 20 492 124 492 256C492 388 388 492 256 492C124 492 20 388 20 256C20 124 124 20 256 20Z" fill="url(#bg)"/>
  </g>

  <g clip-path="url(#squircle)">
    <rect x="20" y="20" width="472" height="300" fill="url(#gloss)"/>
    <circle cx="256" cy="244" r="230" fill="url(#halo)"/>
  </g>

  <path d="M256 27C382 27 485 130 485 256C485 382 382 485 256 485C130 485 27 382 27 256C27 130 130 27 256 27Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="4"/>

  <g transform="translate(64 64) scale(16)" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 3h6"/>
    <path d="M10 3v6.2L5.6 17a2 2 0 0 0 1.8 3h9.2a2 2 0 0 0 1.8-3L14 9.2V3"/>
    <path d="M7.15 15.1h9.7" stroke-opacity="0.95"/>
    <circle cx="10.5" cy="17.95" r="0.95" fill="#FFFFFF" stroke="none"/>
    <circle cx="13.85" cy="18.35" r="0.68" fill="#FFFFFF" stroke="none"/>
    <circle cx="12.1" cy="16.45" r="0.42" fill="#FFFFFF" stroke="none" fill-opacity="0.85"/>
  </g>
</svg>`;

async function main() {
  const png512 = await sharp(Buffer.from(iconSvg), { density: 144 }).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(assetsDir, 'icon.png'), png512);

  // square canvas PNGs for ico (multi-resolution)
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const buffers = [];
  for (const size of sizes) {
    // Render from the vector at each size so small variants stay crisp.
    const buf = await sharp(Buffer.from(iconSvg), { density: 144 }).resize(size, size).png().toBuffer();
    buffers.push(buf);
    if (size === 32) fs.writeFileSync(path.join(assetsDir, 'tray.png'), buf);
    if (size === 256) fs.writeFileSync(path.join(assetsDir, 'icon-256.png'), buf);
  }
  const ico = await pngToIco(buffers);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
  fs.writeFileSync(path.join(assetsDir, 'icon.ico'), ico);
  console.log('Icon generated:', path.join(assetsDir, 'icon.png'), fs.statSync(path.join(assetsDir, 'icon.png')).size, 'bytes');
  console.log('ICO generated:', path.join(buildDir, 'icon.ico'), ico.length, 'bytes');
}

main().catch((err) => { console.error(err); process.exit(1); });
