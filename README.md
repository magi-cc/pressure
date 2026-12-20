# PRESSURE

**Two free throws. The whole stand is watching.**

A small 3D browser game about the most stressful thing in youth basketball: stepping up to the free-throw line with 0.0 seconds on the clock, down by one, while the parents in the stands won't stop shouting. The rival parents mock you. Your own parents "help" (which is worse). If your pressure meter hits 100%, you ask to be subbed out and run to the bench.

Play it: **https://magi-cc.github.io/pressure/**

The game is in Catalan. More languages may come later.

## Inspiration

The idea and format come from Sinda Khenine's **[Parallel Park While Everyone Watches](https://games.sindakhenine.com/parking/)**. Like that game, this one takes an everyday anxious moment, puts an audience on top of it that comments out loud, and adds a shame/pressure meter that makes you give up when it fills.

PRESSURE moves that idea to a youth basketball court. Every level is a real sports hall from a Catalan youth league.

## How to play

- **Touch / mouse:** press anywhere, drag **down** to charge power and **sideways** to aim, then release to shoot.
- **Keyboard:** hold **Space** to charge and release to shoot. **← →** aim, and holding **R** makes you breathe. **Space** (or **Enter**) also presses the main button on every screen (draw, play, next court, new draw), so you never need the mouse.
- **Breathe** lowers your pressure, but the 5-second free-throw clock keeps running.
- Pressure goes up with every shout from the stands, every miss and every 5-second violation. The higher it gets, the more your aim and power shake.

### Campaign

- There are 17 courts. Before you start, a **draw** shuffles them, and the order it gives decides the difficulty, from *Easy* to *Final*.
- Make **at least one** of the two free throws to clear a court and move on to the next, harder one.
- You have **3 lives**. Each court you don't clear (or where you ask to be subbed out) costs one, and you replay it.
- The campaign ends when you clear all 17 courts (**champion**) or lose your last life (**eliminated**). Only then do you get the campaign report card (*Acta de la campanya*): a grade from S+ to F that you can download as a PNG or share.
- From the *Medium* courts on, the referee and both coaches (the rival one is Miguel) step onto the court and shout nonsense of their own.
- A row of small dots in the HUD shows the courts you've cleared and how many are left. Progress is saved in your browser.
- The ball is inspired by the one used in Catalan youth competitions: tan-orange pebbled leather, thin black seams and blue-and-yellow lettering (no real brand logos). Your player is always the same: blue kit and a jersey number drawn once and kept.

## Tech

- [Vite](https://vite.dev/) + [Three.js](https://threejs.org/). Plain JavaScript modules, no framework.
- All geometry is procedural (no 3D models). The ball physics is hand-made: gravity, rim torus collisions, backboard, net and floor.
- Sound effects and the crowd murmur are synthesized with the Web Audio API.
- The crowd voices are pre-generated MP3s made with [ElevenLabs](https://elevenlabs.io/) (`eleven_v4` with audio tags such as `[shouting]` or `[sighs]`).

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run preview  # serve the build
```

## Project structure

```
src/
  main.js         game loop and flow (title → draw → shots → result)
  campaign.js     draw, progress and pass rule
  courts.js       the 17 venues and the difficulty curve
  scene.js        procedural sports hall, hoop and shooter
  ball.js         ball physics
  crowd.js        spectators, reactions and who shouts
  pressure.js     pressure meter, shot clock and grades
  input.js        touch, mouse and keyboard
  audio.js        Web Audio effects and voice playback
  ui.js           HUD, speech bubbles, title screen and report card
  i18n/ca.js      all texts and crowd lines (Catalan)
public/voice/ca/  crowd voice MP3s + manifest.json
scripts/          voice generation script (ElevenLabs API)
```

## Adding things

- **A new court:** add an entry to `VENUES` in `src/courts.js` with the venue name, town, address, the rival stand colours, a floor style and the usual match hour. Difficulty is not set per court, because the draw assigns it.
- **New crowd lines:** add them at the **end** of their group in `src/i18n/ca.js`. Each line's id (`<group>_<NN>`) matches its MP3, so inserting a line in the middle would mismatch the audio.
- **Generate missing voices:** put an ElevenLabs API key with text-to-speech permission in `.env.local` as `ELEVENLABS_API_KEY`. Then run `node scripts/generate-voices.mjs --dry-run` to preview, and run it without `--dry-run` to generate only the missing files.

## Privacy

The game only uses public information about the venues: the hall's name, address and town, plus the kit colours used for the stands. It contains no names of players, coaches, club staff or teams, no contact details and no league categories. The crowd lines are friendly teasing and never insult the kids.
