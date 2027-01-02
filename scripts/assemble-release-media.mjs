import fs from 'node:fs';
import { createHash } from 'node:crypto';

// The album uses fast-start, non-fragmented MP4s with 32-bit box lengths.
// Return views into the verified data, only at actual box boundaries.
function boxes(data, name) {
  const matches = [];
  for (let start = 0; start < data.length;) {
    const size = data.readUInt32BE(start);
    if (size < 8 || start + size > data.length) throw new Error('Invalid album MP4 box');
    if (data.toString('ascii', start + 4, start + 8) === name) {
      matches.push(data.subarray(start, start + size));
    }
    start += size;
  }
  return matches;
}

// Keep every sample offset, edit list and keyframe intact. Mark the audio
// track description as padding so mobile players see only a video track.
// The original file, including its soundtrack, stays available unchanged.
function pictureOnly(video) {
  const [movie] = boxes(video, 'moov');
  const tracks = boxes(movie.subarray(8), 'trak');
  const handler = track => {
    const [media] = boxes(track.subarray(8), 'mdia');
    const [descriptor] = boxes(media.subarray(8), 'hdlr');
    return descriptor.toString('ascii', 16, 20);
  };
  const sound = tracks.find(track => handler(track) === 'soun');
  if (tracks.length !== 2 || !sound || !tracks.some(track => handler(track) === 'vide')) {
    throw new Error('Expected one video and one audio track for the album');
  }
  sound.write('free', 4, 'ascii');
  sound.fill(0, 8);
  return video;
}

// Keep the parts private. Verify the approved web file before publishing.
function assembleVideo(slug, parts, expectedHash, name = 'video', directory = 'songs/2026/12') {
  const source = new URL(`../content/video/${slug}/`, import.meta.url);
  const output = new URL(`../media/${directory}/${slug}/${name}.mp4`, import.meta.url);
  const video = Buffer.concat(Array.from({ length: parts }, (_, index) =>
    fs.readFileSync(new URL(name + '.part' + String(index).padStart(2, '0'), source))
  ));
  if (createHash('sha256').update(video).digest('hex') !== expectedHash) {
    throw new Error(`Video verification failed for ${slug}/${name}.`);
  }
  fs.writeFileSync(output, video);
  if (slug === 'gimme-a-minute' || slug === 'im-santa-baby' || slug === 'time-after-time') {
    fs.writeFileSync(new URL(`${name}.picture.mp4`, output), pictureOnly(video));
  }
}

export function assembleTimeAfterTime() {
  assembleVideo('time-after-time', 3, '620f827ac129781a929e7c522df2781bb66aa2ff110ef92bb0571990ed4e9e9e');
}

export function assembleLyraFilm() {
  assembleVideo('numbness-as-a-trap', 3, '4d67e1dfc54a7eabf300cacd56a3646b95f83ab321bc7f88bba24575624231b5', 'lyra-film', 'collections/sad-music/2026');
}

export function assembleReleaseMedia() {
  assembleLyraFilm();
  assembleTimeAfterTime();
  assembleVideo('im-santa-baby', 3, 'ccd06779e9111d597f8740d0083dd55dfc5153f257ea4eb139b2ae2294b822cc');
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
  assembleVideo('gimme-a-minute', 3, '6c85ec88e600f3ffcc24626595c143b14de1e6c793c5734087d6f5a88c84d0d3', 'i-can-fix-her');
  assembleVideo('gimme-a-minute', 3, '2366cbcdb2f0ce02769ddc0e725fa5e3408577dcfb5b7d5b29f2364554c189b9', 'she-meant-snow');
}
