# JahnRhythm

**live:** https://jahnavivish.github.io/JahnRhythm/

started as an unofficial web rebuild of harmonix's *VidRhythm* (iPad, 2015, long gone from the
app store) in react + vite. now it's my songs, my layout and my video looks on that engine.
you record one short sound per song part on camera, then the song plays back built entirely
out of your sounds and the video cuts between your clips in the original's layouts.

there's no backing track. every note in the song is one of your recordings, retriggered and
pitch shifted. the `.mp3` in each song bundle is only a ~10s preview for the song picker.

## running it

just my stuff (my songs, my scrapbook layout, my looks), same as the live site:

```bash
nvm use
npm install
npm run songs   # needs ffmpeg for the previews
npm run style
npm run dev
```

harmonix's original songs and styles work too if you have your own copy of `VidRhythm.app`
(unzipped from the ipa). they're never in this repo:

```bash
npm run import -- path/to/VidRhythm.app   # writes public/content (gitignored)
npm run songs && npm run style            # the import wipes content/, so these go after
```

the live site is built by `.github/workflows/pages.yml` on every push to main, from a clean
checkout, so only my stuff ships. don't deploy a local `npm run build` if you've imported,
it'd copy harmonix's content into `dist/`

needs a browser with webgl2, audio worklets and camera access. chrome is the most tested.

## my songs

`songs/` has six of mine (funky worm, huge ham, leftfield jam, raw attraction, sprawling desk,
vintage control),
made as groovebox loops.
`npm run songs` turns each one into the same files a harmonix song imports as (song.json,
song.mid, preview.mp3) and adds it to index.json, so the app can't tell them apart. run it
after `npm run import`, since the import wipes `public/content`.

each song is a `song.mjs` next to its `.als`:

- **parts**: the 6 sounds you record. the drumbox gets split into kick/snare/hats by key,
  bass/chords/lead stay pitched. chords go top note on the main track, the rest on layers,
  same as harmonix does it
- **sections**: the arrangement, a couple bars at a time. which parts play, which scene
  layout shows, who's in which slot. loops keep their phase from beat 0 like in the set
- a set can have several tracks with the same name (raw attraction has four minimons).
  `'MiniMon MIDI#2'` picks one, and a section's `clips` swaps what a part plays for that
  section, so they take turns instead of all going at once

change the arrangement there and rerun `npm run songs`.

## looks

on top of whatever style is picked, a look restyles every tile live in the shader. they're
the effects from my dither lab (bayer dither, halftone dots, line screen, grain, its
palettes), and they kick on every hit: cells get chunkier and settle back. a look can give
each part a different effect. they're all in `src/video/looks.ts`.

## gifs instead of a camera

every part can use the camera, a gif, or a clip you upload. you still make the sound into the mic,
the gif is just the picture. the picks in `src/capture/gifs.ts` stream from giphy, nothing's saved
in the repo. to search giphy too, get a key at developers.giphy.com and put it in `.env.local`:

```
VITE_GIPHY_KEY=your key
```

then restart `npm run dev`. new keys are beta keys (100 searches an hour), fine for local

## how the original content works

the binary is fairplay encrypted so none of this comes from code, it's all worked out from
the bundles and checked against all 32 songs and 16 styles (see `src/midi/arrangement.test.ts`).

**`.vidsong`**
- `<id>.plist`: title, artist, and the 6 parts you record. pitched parts have a `Guide Note`
  (what you're asked to sing) and a `Root Note` (the midi note that plays your take unshifted).
- `<id>.mid`: format 1. one `SAMPLE ...` track per voice. a track named like `SAMPLE 1 1` or
  `SAMPLE kick 1` (ends in a space + number) is an extra layer of the track before it, the same
  recording through a second chain, like a lowpassed sub under a kick. track names are
  otherwise inconsistent between songs so this is the only rule that holds. cc7 is volume,
  cc10 is pan.
- `EVENTS` track: text markers `[scene scn.3.f1.c]` switch the style scene, `[end]` ends the song.
  its notes decide which part shows in which screen slot: `key = 24 + 12 * part + slot`.
- `<id>_filters.plist`: one effect chain per `SAMPLE` track in track order, each a loose list of
  effect dicts, a label and a gain in db. plus a master chain. params written as `"cc05 0 0.5"`
  follow that cc on the track between min and max.

**`.vidstyle`**
- `scn.<n>.f<x>.<s|c|finale>.plist`: one file per scene marker. a 1024x768 stage, origin bottom
  left, targets placed by center with a slot, mask and optional frame image.
- `postprocs.plist`: per-part levels / colorize / horizontal_displace. these map 1:1 onto the
  `#ifdef`s in `SampleTargetShader.fsh`, which ships in the bundle as plain text and is ported
  in `src/video/shaders.ts`.
- `animations.plist`: per-part scale pulse.

## how this one works

- `tools/import-content.mjs` turns the bundles into json, midi is copied as is
- `src/midi/` smf parser + the layout rules above
- `src/capture/` camera and mic. an audio worklet takes raw mic pcm and `requestVideoFrameCallback`
  grabs square frames, both stamped on the audio clock. the take is trimmed to the sound,
  normalized, and pitched takes get yin pitch detection to correct them onto the guide note
- `src/audio/` lookahead scheduler on the audio clock, effect chains in web audio
- `src/video/` webgl2. each take's frames sit in a texture array, the renderer picks the frame
  from the same note + playback rate the audio uses, so picture follows sound
- save video records the canvas and the mix with MediaRecorder

## what's not the same

- effect params are harmonix's but the dsp is mine, so echo/flange/chorus/reverb won't sound identical
- contrast in the shader is "partially precomputed" in the original, using (1+c)/(1-c)
- pitch correction moves the whole take to the guide note, folded to the nearest octave
- a limiter on the output that the original chains don't have
- the original let you reuse recordings across songs and saved them. takes here live in memory
  until you reload
- a/v alignment uses the browser's reported latencies, it can be a frame or so off
