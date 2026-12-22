import fs from 'node:fs';
import { createHash } from 'node:crypto';

// Keep the parts private. Publish one seekable MP4 per release, after
// checking it against the approved web file.
function assembleVideo(slug, parts, expectedHash) {
  const source = new URL(`../content/video/${slug}/`, import.meta.url);
  const output = new URL(`../media/songs/2026/12/${slug}/video.mp4`, import.meta.url);
  const video = Buffer.concat(Array.from({ length: parts }, (_, index) =>
    fs.readFileSync(new URL('video.part' + String(index).padStart(2, '0'), source))
  ));
  if (createHash('sha256').update(video).digest('hex') !== expectedHash) {
    throw new Error(`Video verification failed for ${slug}.`);
  }
  fs.writeFileSync(output, video);
}

export function assembleReleaseMedia() {
  assembleVideo('motherfuckin-grinch', 2, '7d43b7c0893ed3906d3f5d8088305574c52729beef61605fc38b7a0a33c8b9dc');
  assembleVideo('silence-is-violence', 3, 'e8633bcfbeb54536d9c1aed0eedb64a533ace89d688fbe43cb8f14462e0894c9');
  assembleVideo('krampus', 3, '825e330e31a0561034efc5766d95bcc780298f20be0e99f31c0d7ae10a01904a');
}
