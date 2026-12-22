import fs from 'node:fs';
import { createHash } from 'node:crypto';

// Keep the parts private. Publish one seekable MP4 per recording, after
// checking it against the approved web file.
function assembleVideo(slug, parts, expectedHash, name = 'video') {
  const source = new URL(`../content/video/${slug}/`, import.meta.url);
  const output = new URL(`../media/songs/2026/12/${slug}/${name}.mp4`, import.meta.url);
  const video = Buffer.concat(Array.from({ length: parts }, (_, index) =>
    fs.readFileSync(new URL(name + '.part' + String(index).padStart(2, '0'), source))
  ));
  if (createHash('sha256').update(video).digest('hex') !== expectedHash) {
    throw new Error(`Video verification failed for ${slug}/${name}.`);
  }
  fs.writeFileSync(output, video);
}

export function assembleReleaseMedia() {
  assembleVideo('motherfuckin-grinch', 2, '7d43b7c0893ed3906d3f5d8088305574c52729beef61605fc38b7a0a33c8b9dc');
  assembleVideo('silence-is-violence', 3, 'e8633bcfbeb54536d9c1aed0eedb64a533ace89d688fbe43cb8f14462e0894c9');
  assembleVideo('krampus', 3, '825e330e31a0561034efc5766d95bcc780298f20be0e99f31c0d7ae10a01904a');
  assembleVideo('gimme-a-minute', 3, 'a0b5a6e7231ae7a260e9a7c8bdf65a3f2440d76e386968fe6518b1c96481f09b', 'along-the-way');
  assembleVideo('gimme-a-minute', 3, '381bb09cb74fa53a72ccf5dc016738e4563d21b554264666bd9cc40fd96aa87c', 'weird-ai');
  assembleVideo('gimme-a-minute', 3, '18c8cc10eea8f05c66a83c9925d49727853e0ecf4cb6e76a635fd4f3552ccc82', 'technically');
  assembleVideo('gimme-a-minute', 3, '48848673975ba6132762105e723562451f68c220dc0aad974c2aca91b84158d8', 'role-play');
  assembleVideo('gimme-a-minute', 3, '7b551a7ce88231efae97f9120420161e44a0780003cd19cb622bd96397ba8b93', 'onlygrans');
  assembleVideo('gimme-a-minute', 3, '25cd3b286b826f8618746321e8cbb9ffcebba0a47e07b0a0608caec80efde640', 'july');
  assembleVideo('gimme-a-minute', 3, '3a34b00d194509b0f839af0ed5800a0bd4c8982531d3e757b5dd1bb8a5c3e63f', 'super-like');
  assembleVideo('gimme-a-minute', 3, '08396d60a4aee909ad5a1c31400eed9689934a829e394cfcd19a7abac79ff43e', 'mostly');
}
