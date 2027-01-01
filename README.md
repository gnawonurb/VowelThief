# Vowel Thief

A thief has stolen every vowel from a word — steal them back before the clock runs out.

![Vowel Thief title screen](screenshots/1-start.jpg)

## The game

The word on screen shows only its consonants, with blanks where the vowels were stolen — H_LLO W_RLD — plus a clue, like "a greeting". Your vowel tiles sit below. Click a blank, then a vowel tile — or just type the letter. A right letter scores +10, a wrong one costs 1 second. Solve 8 words in 60 seconds; a clean word builds your streak. From round 3 the thief also steals one consonant — a hostage.

- **Click a blank, then a vowel tile** — place a vowel (or just type the letter)
- **← / → / Tab** — move between blanks
- **Backspace** — take a letter back
- **P** — pause · **M** — music · **Space** — start / play again

Your best score is kept in the browser. Add `?seed=N` to the URL to replay the same word order.

## Screenshots

![Playing a round](screenshots/2-play.jpg)
![A solved word](screenshots/3-feedback.jpg)
![The thief caught](screenshots/4-end.jpg)

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step and no network requests — everything the game loads is a file under `game/`, and it plays offline.

## Files

- `game/src/world.js` — game state and rules: rounds, timer, scoring, streaks
- `game/src/wordlist.js` — the words and their clues
- `game/src/render.js` — all canvas drawing
- `game/src/main.js` — boot, input handling and the game loop
- `game/src/input.js` — keyboard + pointer
- `game/src/music.js` — WebAudio music
- `game/src/config.js` — tuning constants and palette
- `game/src/random.js` — seeded RNG behind the word order
- `serve.ts` — a tiny Node static server for local play

## License

MITNC-1.0 — see [LICENSE](LICENSE).
