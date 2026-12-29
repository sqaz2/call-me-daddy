# Streaming media foundation

The public player URLs stay under `/media/...`. The Worker handles numbered song redirects first, passes ordinary music-site pages to static assets, and provides proper single-range HTTP responses for audio and video files.

## Current delivery

- Full requests stream from the existing bundled static assets.
- `Range: bytes=...` requests return `206 Partial Content`, `Content-Range`, and only the requested bytes.
- Invalid or multiple ranges return `416 Range Not Satisfiable`.
- Existing page, player, share, and SoundCloud URLs do not change.

For the Care and Walk Away recording and setup video, the bundled fallback can stream a byte range as data arrives. It stops reading at the requested end. Tests check the two published sizes in `worker/index.mjs` against the files. Refresh those sizes if either file changes. A seek still has to skip earlier bytes when storage ignores the range. Other bundled files retain their existing fallback.

## Gradual R2 migration

The Worker already checks an optional R2 binding named `MEDIA_BUCKET` before the bundled asset fallback. Objects use the same key as the public URL without its first slash; for example:

```text
Public URL: /media/songs/2026/08/anti-generative-ai-diss/audio.mp3
R2 key:     media/songs/2026/08/anti-generative-ai-diss/audio.mp3
```

After the Cloudflare bucket exists, add its binding to `wrangler.jsonc`:

```jsonc
"r2_buckets": [
  {
    "binding": "MEDIA_BUCKET",
    "bucket_name": "call-me-daddy-media"
  }
]
```

Files can then move one at a time. A missing R2 object automatically falls back to the bundled asset, so migration does not require changing song data or breaking old Facebook links.

## Invited anti-AI tracks

`data/anti-ai-collection.js` is the collection source of truth. The first four records belong to the Call Me Daddy run. Future guest records should keep a distinct creator name, original source link, cover permission, and either a hosted `/media/community/...` path or an external listening page.

The public page intentionally does not accept anonymous uploads. Turning submissions on later requires a moderation decision, permission/credit fields, durable metadata, and storage limits before an upload form is safe to publish.

## StarMuff soundtrack

`data/starmuff-playlist.mjs` preserves the original 50-track `/api/winhamp/tracks` catalogue, including source titles and exact upstream paths. WinHamp offers it as a separate library and an explicit All music option. These game cues do not enter ordinary Call Me Daddy radio.

The allowlisted `/media/starmuff/` URLs stream through the `STARMUFF` service binding to the existing StarMuff Worker. GET/HEAD and byte-range responses pass through without buffering the audio or forwarding visitor cookies. This keeps the spectrum and seeking on the music site’s origin while StarMuff retains its original audio files.
