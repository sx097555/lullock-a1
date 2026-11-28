# Lullock: Moon Phase Dial

A slow bedtime puzzle for desktop Chrome. One session, one dial: turn the ring
of eight moon phases by hand — drag anywhere, or use the arrow keys — and carry
the full moon up to the gold marker at the top. As the moon settles, the night
deepens: the sky darkens, the hum quiets, and the session closes on three slow
breaths. No score, no timer, no fail state.

## How to open it

Serve the `game/` folder with any static server and open `index.html`:

```sh
cd game
python3 -m http.server 8080
# open http://localhost:8080
```

No install, no network: every file the game loads lives under `game/`, and the
soft hum is synthesized live with WebAudio.

## How it plays

- **Drag** (or ← → keys) to turn the dial. It turns at a gentle pace, never
  faster than your hand asks.
- The full moon starts a slow turn away from the gold marker. Bring it home
  and the puzzle settles.
- Watch the sky dim and the sound fade as you go. When the moon settles,
  breathe in for four, out for six, three times — then good night.
- Click anywhere after the last breath to begin a new night.

Built for the make.fun bounty "Lullock: the bedtime puzzle that dims you to
sleep". Original art, sound and code — nothing copied.
