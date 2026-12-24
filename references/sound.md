# Sound (optional)

Part of the wordpress-demo-video skill: read SKILL.md first.


Demos are silent unless the person asks for sound. Offer it once, in one line, when you deliver the first video: clicks and typing, music, a voice-over, or any mix. Add it after the picture is approved, because sound follows the timings in the scene.

```bash
# Music from a library (Artlist or any other): bring in the file they downloaded. Needs no key.
node $SKILL/kit/sound.mjs place <demo> --music ~/Downloads/track.wav

# Or make music with ElevenLabs: needs the person's own ELEVENLABS_API_KEY, and each call spends their credits. Say so before the first call.
node $SKILL/kit/sound.mjs music <demo> --seconds <video length> --style "soft felt piano, light marimba plucks, warm and friendly"

# Clicks, typing and the music bed: times are seconds in the finished video (the scene's T values plus INTRO)
node $SKILL/kit/sound.mjs place <demo> --clicks 3.15,10.85,12.45 --typing 3.45-5.35,6.1-9.6 --music
```

- **Clicks and typing need no key.** The sounds ship in `kit/sounds/`. One click per `press(...)` in the scene, at the same time. One typing stretch per run of typing, at most 8 s each.
- **`place` rewrites its own block** in `index.html` (between `sound:start` and `sound:end`), so run it again whenever timings change. With no options it removes all sound.
- **Ask which service they use** for music and voices before suggesting one. Many companies already have a licence, with Artlist for example. If a connector for that service is available in the session, you can find or make the audio through it; say first if that spends credits or uses a download.
- **A track from anywhere:** `place --music <file>` takes mp3, wav, m4a and similar, and brings it to the level the kit expects. After that, plain `--music` keeps using it. A track longer than the video fades out over the last 2 s. The person needs the right to use the track where the video will be shown.
- **No track and no ElevenLabs key:** add clicks and typing only, and say that music needs one or the other. Do not write music in code.
- **Levels:** music at 0.5, clicks 0.8, typing 0.5, which lands near −18 LUFS with no voice. With a voice-over the music drops to 0.2. Change the music with `--music-volume`; a level you set is kept the next time you run `place`.
- After rendering, run `npx hyperframes audio <video> --json` and report the loudness. You measured it; you did not hear it. Say so, and ask the person to listen.

### Voice-over

A spoken voice-over is one recording per sentence, each starting at a time you choose. The recordings can come from any service (Artlist, another AI voice, a person with a microphone), or the kit can make them with ElevenLabs. Show the person the script before anything is recorded.

1. **Write the script** in `<demo>/voice.txt`, one sentence per line: the second it starts, a colon, the words.

   ```
   0.4: Here is how to write and publish a post in WordPress.
   3.2: Start with a title.
   6.0: Then write your first paragraph.
   ```

   Start each line when its step starts on screen (the caption times in the scene, plus `INTRO`). Write for the ear: short sentences, what the person is doing and why, never the name of a control read aloud. About two and a half words fit in a second. Leave the closing card a line of its own or silence.
2. **Record it**, in one of two ways.

   **Anywhere else:** one audio file per line of `voice.txt`, named in order (`1.wav`, `2.wav`, ...), in one folder. Use the same voice and settings for every line. Then:

   ```bash
   node $SKILL/kit/sound.mjs voice <demo> --from <folder>
   ```

   It needs no key. It cuts the silence at both ends, brings every line to the same level and prints which file goes with which line. Check that list: it matches by file name order and cannot hear what is said. Run it again after replacing a file or changing a time.

   **With ElevenLabs:** needs the person's own `ELEVENLABS_API_KEY` and spends their credits by the character, so say so first.

   ```bash
   node $SKILL/kit/sound.mjs voice <demo>                # the default voice
   node $SKILL/kit/sound.mjs voices                      # the person's voices and their ids (spends nothing)
   node $SKILL/kit/sound.mjs voice <demo> --voice <id> --speed 1.05
   ```

   Both print when each line starts and ends, and flag any that runs into the next line or past the end. Fix `voice.txt` and run it again. With ElevenLabs only lines whose words changed are recorded again; with your own files, replace the recordings that changed.
3. **Place it** with everything else, then render: `node $SKILL/kit/sound.mjs place <demo> --voice --music --clicks ... --typing ...`.

- **If the words do not fit the picture**, change the words first. If a step truly needs longer, lengthen that step in the scene (`T`) and move the later lines; do not speed the voice past 1.1.
- **Captions stay.** Many people watch without sound, so the step captions remain with a voice-over unless the person asks to drop them.
- **Another language:** write `voice.txt` in that language. The default ElevenLabs model speaks it; pick a voice that suits it with `voices`.
- **Typing sound under a voice** is distracting: leave `--typing` out, keep the clicks.
- With ElevenLabs, changing the voice or speed records every line again.

### Timing to the beat

When a demo has music and no voice-over, the big moments can land on its beats. Offer it when the person adds music or asks for it to be "cut to the beat"; do not do it unasked.

```bash
node $SKILL/kit/beats.mjs <demo> --dry     # what would move, and by how much
node $SKILL/kit/beats.mjs <demo>           # move it, then render
node $SKILL/kit/beats.mjs <demo> --undo    # the original times back
```

It finds the beats in `assets/sound/music.mp3` and rewrites `INTRO` and `T` in the scene: the end of the opening card, every click, press and drop, the result appearing and the closing card go to the nearest beat. Typing, pointer moves, captions and zooms keep their place between them, and the video's length does not change. Clicks and typing sounds already in the demo are moved too.

- **Any track works** if it has a clear pulse. After changing the music, run it again: it starts from the times the demo had before.
- **Nothing moves more than 0.4 s** (`--max`). A moment with no beat that close is left alone and listed. This often happens to the closing card, because the music's last beat comes before it. Tell the person.
- **Choose the moments** with `--moments clickTitle,published`, using names from `T`.
- **`T` must hold plain numbers**, one entry per line, as in the template. New moments are picked up by name: `click…`, `press…`, `…Down`, `drop`, `published`, `ready`, `live`, `outro`.
- **With a voice-over it refuses**, because the picture should follow the words. `--with-voice` overrides that; check every spoken line still fits afterwards.
- Look at the frames around each moved moment. You measured the beats; you did not hear them. Say so.

