# Rules for AI agents working on the Android app

The website's rules (root `AGENTS.md` on `main`) still apply to anything the app reads from the site.

## Holiday theme (Christmas 2026)

- The app matches the website's Christmas look: snow falling OVER the screens (under the top bar, bottom tabs and sheets) and a small Santa hat on the "C" of the "Creative Dimensions" logo in the top bar. The app's normal background (`SiteBackground`) stays as it is. The owner turned down string lights as looking cheap; keep the look premium.
- Code: `HolidayDecor.kt` (`HolidayTheme`, `HolidaySnow`, `HolidayHat`), `HolidaySnow()` in the root `Box` in `App.kt` right after the screens' `AnimatedContent`, and `HolidayHat` next to the logo in `TopBar` in `App.kt`.
- On/off: `HolidayTheme.ENABLED`. It also shows only between `START` and `END` (Dec 1 2026 to Jan 7 2027, Lebanon time), so the snow and the hat turn themselves off without a new version. To reuse it next year, change the dates.
- Performance on mid-range Android phones is a requirement (the website's first snow lagged on Android). Keep the snow as ONE `Canvas`: flake looks drawn once into small bitmaps and copied with `drawImage`, frame state read only in the draw phase (no recomposition per frame), about 30 fps, fewer flakes on low-RAM phones, no blur/`RenderEffect`, no composable per flake, and a still frame when the phone's animations are turned off. The snow has no pointer input, so every tap goes through to the screen under it; keep it that way.
- Launcher icon: `ic_launcher_foreground.xml` points to `launcher_full_christmas.png` (the current icon unchanged, with a shaded Santa hat with a fur brim sitting on the swoosh's left curve; no snow, the owner wanted only a proper hat). A launcher icon can't switch itself back by date, so the first update after January 7 2027 must point it back to `launcher_full.png`. We chose this over switching between two launcher activity-aliases at runtime, because disabling the alias the user's home-screen icon points to can remove that icon or the app's shortcuts on some launchers. The themed (monochrome) icon is unchanged.
