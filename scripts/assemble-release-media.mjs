import fs from 'node:fs';
import { createHash } from 'node:crypto';

// Keep large originals in non-public source parts. Publish a single seekable
// file only after verifying every byte against the artist's upload.
export function assembleReleaseMedia() {
  const source = new URL('../content/video/motherfuckin-grinch/', import.meta.url);
  const output = new URL('../media/songs/2026/12/motherfuckin-grinch/video.mp4', import.meta.url);
  const video = Buffer.concat(['video.part00', 'video.part01'].map(file => fs.readFileSync(new URL(file, source))));
  const sha256 = createHash('sha256').update(video).digest('hex');
  if (sha256 !== '7d43b7c0893ed3906d3f5d8088305574c52729beef61605fc38b7a0a33c8b9dc') {
    throw new Error('The Motherfuckin’ Grinch video does not match the original MP4.');
  }
  fs.writeFileSync(output, video);
}
