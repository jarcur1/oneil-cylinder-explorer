# Meridian · playable review

[Open the local comparison gallery](index.html) · [Original measurements](../meridian-reference/capture.json) · [Targets set in #26](https://github.com/jarcur1/oneil-cylinder-explorer/issues/26#issuecomment-7643629876)

## Walkthrough

From the checkout, run `npm ci` on first install, then `npm run dev`. Open the printed local URL, choose **Or visit Meridian** and click to capture the mouse. High is the default. Add `?meridian=performance` or `?meridian=cinematic` to the game URL before entering to compare. Use a private window for a separate save; no reset needed. The game remembers jobs and discoveries, not your position.

1. **G** opens the map. Mark Meridian South, south and east of the promenade spawn. Walk with **WASD**. From the Line 02 pad follow the paving north; compare the stalls, passing pedestrians and flower border at 12:00 and 23:00. **Esc** opens the clock controls; pause the clock to hold the light.
2. At the café look east toward Lantern Court and move sideways to see the glass. Check the transition at 19:45. The counters and lobby are displays. At the crossing turn west, then north to the brass compass. Visit the public library on the west side.
3. Use **E** at the street lift on the north cross-street to reach the 9 m Skywalk. Look up across the cylinder. Compare with the Civic Tower’s 42 m Skyroom. Return to Meridian South for Line 02 to Stillwater and look back from the reserve or Lens.

## What the presets cost

Medians of three runs per preset, with changes from the single pre-remaster reference in parentheses. Frame intervals in ms; calls and triangles are walk p95; textures are peak counts, not VRAM. Entry is navigation to enabled Meridian button on local Vite, not production download time.

| Preset | Median ms | p95 ms | Calls | Triangles | Textures | Entry ms |
|---|---:|---:|---:|---:|---:|---:|
| #26 | 16.7 | 17.0 | 837 | 523,692 | 151 | 2,941 |
| Performance | 33.2 (+16.5) | 33.6 (+16.6) | 843 (+6) | 543,838 (+20,146) | 158 (+7) | 3,870 (+929) |
| High | 33.1 (+16.4) | 33.5 (+16.5) | 843 (+6) | 571,902 (+48,210) | 159 (+8) | 3,974 (+1,033) |
| Cinematic | 17.2 (+0.5) | 33.5 (+16.5) | 843 (+6) | 571,902 (+48,210) | 159 (+8) | 3,949 (+1,008) |

| Preset | Limits: median / p95 ms; calls / triangles / textures; entry | Worst matched growth: calls / triangles vs limit | Misses |
|---|---|---|---|
| Performance | 17 / 20; 850 / 550k / 165; 3.3 s | +5.66% / +3.04% vs 5% | Both intervals, entry, Lantern Court calls |
| High | 20 / 25; 950 / 650k / 200; 3.8 s | +5.93% / +8.62% vs 10% | Both intervals and entry |
| Cinematic | 33.3 / 40; 1,100 / 800k / 245; 4.5 s | +5.93% / +8.62% vs 20% | None on this route |

**Do not rank tiers by a single run.** The three walk medians were 33.2/33.2/33.1, 16.9/33.2/33.1 and 17.2/16.8/33.1 ms respectively. Display-paced intervals can skip a refresh. Cinematic has looser limits, not proven higher speed. Versus #29, High went from 870 to 843 p95 calls and 571,830 to 571,902 triangles: batching trades slightly coarser culling for fewer submissions. Performance saves 28,064 triangles relative to High by simplifying foliage, and skips halos and glass reflections. High keeps the full gardens and reflections; Cinematic sharpens contacts and adds grazing highlights. No preset changes automatically.

**Elevated camera pass**, median / p95 ms: Performance 50.0 / 66.9, High 33.4 / 50.2, Cinematic 33.4 / 50.1. This is a separate noon camera sweep along the Skywalk (arc −12 to +12 m, world Y 520, eye 10.7 m, looking toward the court); simulation still runs around the fixture spawn. No equivalent #26 moving baseline or elevated budget. Wide views are a remaining risk.

## Protocol and raw evidence

Chromium 158.0.8127.18, Windows x64, i7-1355U, Intel Iris Xe ANGLE/D3D11, 1280 × 800, DPR 1. No software timings mixed in. Other devices and browsers are unmeasured. A fresh fixture at noon walks north from arc 21 m, Y 365 → 400. Fixed 1/30 s simulation steps, 30 warm-up and 120 measured RAF intervals per pass. Video is separate. The real HUD starts at 10:00; stills use zero elapsed time and a frozen clock. The extra Skywalk-to-Stillwater view has no before shot. All 36 baseline camera/hour pairs match in each tier.

| Raw JSON | Full capture | Repeat 2 | Repeat 3 |
|---|---|---|---|
| performance | [capture](performance/capture.json) | [timing](performance/repeat-2/capture.json) | [timing](performance/repeat-3/capture.json) |
| high | [capture](high/capture.json) | [timing](high/repeat-2/capture.json) | [timing](high/repeat-3/capture.json) |
| cinematic | [capture](cinematic/capture.json) | [timing](cinematic/repeat-2/capture.json) | [timing](cinematic/repeat-3/capture.json) |

After installing Playwright Chromium, reproduce with PowerShell from the repo root, using a fresh output folder for every pass:

```powershell
$env:HABITAT_REAL_GPU='1'
$env:MERIDIAN_LIGHTING='high' # or performance, cinematic
npm run capture:meridian -- test-results/high-first --showcase
npm run capture:meridian -- test-results/high-second --showcase --timing-only
```

## Visual review

Greenway and Midtown: all 18 matched control pairs had mean absolute decoded RGB channel changes at or below 0.022 on a 0–255 scale (rounded). At most 0.06% of pixels changed by more than 10 levels averaged across channels. No broad relighting or layout change apparent. The market now reads at night without washing out the far wall. Night planting is dark, Performance crowns more angular, and the opposite shore is hard to read at 23:00. Expect some cadence variation in the moving clips.

Four 21-position camera sweeps per tier covered Lantern Court, the café display, nighttime Skyroom and noon Skywalk. All 12 stationary end-frame redraws matched exactly. No obvious glass-order reversal, hard clipping, blown-out glare or large skyline pop in the sampled angles. The café canopy and post occlude Lantern Court at the south end; the view clears as you move north. Skyroom glazing adds noticeable haze at night. Spot checks do not rule out fine shimmer or transient clipping elsewhere.

The production build passed with a bundle-size warning. 33 crowd, clock and save tests and 20 Chromium gameplay checks passed: both tram lines, delivery and planting, library, street and tower lifts, Skywalk, service level, trolley, SL-02 isolation and restoration, gestures, crowds, navigation, pause/map, drone, Lens, skyline and save/reset behavior. Gallery checks covered nine preset/time combinations, video playback and a 375 px viewport.

## Owner review · no rollout yet

- **Keep?** Reflected cylinder glass on High and Cinematic, the warm market against cool streets, and the brass compass.
- **Change?** Decide whether the garden border needs more light at night and whether the Skyroom glass is too hazy. Prioritize elevated frame pacing before broader use.
- **Remove?** Compare the lamp halos and extra grazing highlights against the simpler look. Are they worth the cost?
