<img src="assets/icon.svg" width="64" height="64" alt="">

# Fresh First

**Find out how many reps your exercise order costs you, and get a better one sent to Hevy.**

The later an exercise comes in a session, the fewer reps you get. Fresh First reads your Hevy history, measures that loss for each of your exercises, and reorders your routine around the one that matters most to you.

Live app: **https://fresh-first-sigma.vercel.app** (English and French, phone and desktop)

Built for Hevy Labs, Insight category. Independent project, not affiliated with Hevy. [Version française](README.fr.md)

| 1. Pick what matters | 2. Get the new order | 3. Check the evidence |
|---|---|---|
| <img src="docs/1-choose.png" width="240" alt="A list of exercises, each with the reps lost to the current order"> | <img src="docs/2-new-order.png" width="240" alt="The new order: Triceps Pushdown goes from 11 to 14 reps, three exercises lose one rep"> | <img src="docs/3-evidence.png" width="240" alt="Reps possible after 0, 6 and 12 sets, and sessions done early or late"> |

## Try it (2 minutes)

**Without an account:** open the app. It starts on an example with a made-up lifter, and all three steps work.

**With your Hevy account:**

1. Press **Connect Hevy**, then **Log in with Hevy**, and accept the permissions.
2. Choose a session. Each one shows the reps you could gain.
3. Choose the exercise that matters most to you.
4. Read the new order: what you gain, and what it costs on the other exercises. **Edit** lets you move or add exercises.
5. Press **Send to Hevy**, then **Create the copy**. A new routine named "… (Fresh First)" appears in Hevy. Your original routine is never changed.

**What you need:**

- at least 10 sessions on one exercise, or there is not enough data to measure anything and the app says so;
- a session started from a Hevy routine, for **Send to Hevy** to appear. Otherwise you can copy the order as text;
- a free routine slot: Hevy limits free accounts to 4 routines.

You can also import a Hevy workout export (CSV). It is read in your browser and never uploaded.

## How it works

1. For each session, take the best set of each exercise and convert it to an estimated 1RM (Epley, reps capped at 20).
2. Compare it with your local trend (weighted regression, 25-day kernel, tested session left out), so that progress is not mistaken for fatigue. The same trend is removed from the number of sets already done, or the loss would be overestimated.
3. Measure how that gap changes with the sets already done on related muscles. Each exercise is only compared with itself. The interval comes from resampling whole sessions, widened by 12% so that it holds the true value in about 94% of cases on simulated lifters.
4. Give each exercise its own slope, pulled towards your average when there is little data.
5. Find the best order exactly, by dynamic programming, for up to 16 exercises or supersets. Supersets stay together.

### What it cannot tell you

- It looks at your past, it does not run an experiment. An exercise you often do last may also be the one you do on rushed days.
- Estimated 1RM is less reliable above 12 reps.
- Sleep, meals and rest between sets are not in the data.

When the effect is not clear for an exercise, the app says the estimate is uncertain. When there is nothing to gain, it tells you to keep your order.

## Privacy

There is no database, no analytics and no AI provider. Hevy tokens are encrypted in a cookie the page cannot read. Workouts pass through the server (hosted by Vercel) to your browser, where the analysis runs, without their notes. The page can only talk to its own server (`connect-src 'self'`). Full notice: [privacy page](https://fresh-first-sigma.vercel.app/privacy.html).

## Run it locally

No install, no build step, no dependency. You need a recent version of Node.js.

- Example and CSV import: `node dev.js`, then open http://127.0.0.1:3000.
- With Hevy login: create an OAuth app on developers.hevy.com, copy `.env.example` to `.env`, fill it in, then run `node --env-file=.env dev.js`.

Redirect URI: `APP_URL/api/callback`. Scopes: `read-workout`, `read-exercise`, `modify-routine`, `read-profile`, and nothing else. Never commit your `.env` or your own export.

## Tests

- `node test.js`: the engine. It checks that a known loss is found again on simulated lifters, that none is invented when there is none, and that the optimiser matches every possible order.
- `node test-api.js`: login, reading and sending, against a fake local Hevy.

## Files

- `js/engine.js`: CSV reading, analysis, optimiser (pure functions)
- `js/demo.js`: the made-up lifter, with a known loss of 0.6% per set
- `js/app.js`, `js/list.js`, `js/charts.js`, `js/i18n.js`, `js/theme.js`: screens, list, charts, texts, light and dark themes
- `api/`: Hevy login, workout reading, routine copy
- `dev.js`: local server, equivalent to Vercel
