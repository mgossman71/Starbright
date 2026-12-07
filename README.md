# Starbright Lighting & Sound

**Big dreams. Bright lights.**

Starbright is a one-page website for a lighting and sound company that's still a dream: architectural LED, stage and event lighting, and pro audio. It's also a place to play with light and sound right in the browser.

It's plain HTML, CSS and JavaScript: no frameworks and no build step. All the sound is made live by the browser (the Web Audio API), so the site has no audio files.

![Starbright logo](assets/img/logo-hero.jpg)

## What's on the page

| # | Section | What it does |
|---|---------|--------------|
| — | **Hero** | The Starbright logo in a running LED-strip frame. Click it to see it full size. |
| 01 | **The Dream** | Why Starbright exists. |
| 02 | **The Beat Maker** | A 16-step drum machine and synth. Click squares to place kick, snare, hat, clap, bass, lead, chord and FX sounds, set the tempo, and press Play. Pick a chord for each of 4 loops, or choose a **Mood** (Happy, Emotional, Epic, Chill…) that sets the chords, tempo and synth sound together. Play along live on the pads or the **A–K** keys. Stage beams and an equalizer react to the music. |
| 03 | **Design Your Glow** | A house at night trimmed with permanent LED lights. Pick an occasion (Christmas, Halloween, Fourth of July, Game Day…), an effect (Solid, Chase, Twinkle, Wave, Breathe, Comet) and your own colors. **Play music** makes the house pulse to your Beat Maker beat. **Watch the seasons change** tours a year of holidays. **Copy link to my design** makes a link that opens your exact design. |
| 04 | **Dream Big** | A wall of encouraging quotes, plus notes visitors leave. |
| 05 | **Send a Note** | Leave a kind note and it lights up the Dream Big wall. Notes are saved in your own browser (`localStorage`) and nowhere else. |

Your beat, chords, mood and tempo are remembered in your browser between visits.

## Run it

### With Docker (recommended)

```bash
docker compose up -d --build
```

Then open **http://localhost:8080**.

After editing files, rebuild with the same command. Or, for live editing, uncomment the `volumes:` lines in `docker-compose.yml` and just refresh the browser.

To use a different port, change the left side of `"8080:80"` in `docker-compose.yml`.

### Without Docker

Any static file server works, as long as it serves from the project root (the pages use root paths like `/assets/...`):

```bash
python3 -m http.server 8080
```

Opening `index.html` directly from disk (`file://`) won't work, because those `/assets/...` paths don't resolve.

## Project layout

```
index.html              The whole page
assets/
  css/styles.css        All styles
  js/main.js            Nav, scroll reveals, starfield, Dream Big wall, note form, logo lightbox
  js/stage.js           Shared engine: Web Audio synths, step-sequencer transport,
                        chord progressions and moods' synth tones, stage beams + EQ renderer
  js/beatmaker.js       Beat Maker: grid, pads, presets, chords and moods, keyboard play
  js/glow.js            Design Your Glow: LED house renderer, effects, seasons tour, share links
  img/                  Logo, favicons, gallery images
Images/Logo.PNG         Original full-size logo
Dockerfile              nginx:alpine image serving the static files
nginx.conf              gzip, security headers, caching (JS/CSS revalidate; images cache 7 days)
docker-compose.yml      Runs the site on port 8080
```

## Notes

- **Share links** for Design Your Glow look like `#glow=halloween.comet.ff7a00-8a2be2-39ff14.5.9` (occasion, effect, colors, speed, brightness). A broken or unknown link falls back to tonight's scene.
- **Accessibility:** with *Reduce motion* turned on, animations stop (the lights show a still frame and the seasons tour doesn't animate). Controls are real buttons and can be reached with the keyboard.
- **Link previews:** `og:image` in `index.html` points at the logo in this GitHub repo. Once the site has its own domain, change it to `https://<your-domain>/assets/img/logo-hero.jpg`.
- **Battery friendly:** the Design Your Glow animation only runs while it's on screen.
