#!/usr/bin/env node
// Generates minimal valid 1x1 PNG placeholder assets for Expo builds.
// Color: blue #3158C8 (business app)
const fs = require('fs');
const path = require('path');

const BLUE_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const assetsDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

const buf = Buffer.from(BLUE_PNG_B64, 'base64');
const files = ['icon.png', 'adaptive-icon.png', 'splash.png', 'notification-icon.png'];
for (const f of files) {
  const dest = path.join(assetsDir, f);
  if (!fs.existsSync(dest)) {
    fs.writeFileSync(dest, buf);
    console.log('Created', dest);
  } else {
    console.log('Exists, skipping', dest);
  }
}
console.log('Done.');
