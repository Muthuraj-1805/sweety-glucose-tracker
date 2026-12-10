# Sweety 2.0 redesign verification

## Published gallery refresh — 10 December 2026

The latest gallery contains **17 fresh Chromium captures** of the actual golden UI: the original six paths, dark/confirmation/mobile-doctor views, registration, journal, add/edit/delete dialogs, an active animated 3D overview, month-to-date and daily summaries. Desktop captures use a 1536 × 1024 viewport; mobile captures use 412 × 915. Full-page images extend beyond these viewport heights. Every visible meter is actual software-WebGL geometry, with report/chart/font readiness checks before capture. The active-animation capture additionally verifies changing canvas frames and enabled metallic shine. All 17 images were opened and visually reviewed.

The gold source was already committed on `main` in `8061235`. This refresh also fixes a first-frame demand-rendering race: after installing the reflective environment, the renderer precompiles materials and requests another frame on completion, with an unmount guard. See Three.js [compileAsync documentation](https://threejs.org/docs/pages/WebGLRenderer.html#compileAsync). It does not introduce a continuous animation loop for reduced-motion users. The new capture workflow also waits for the login heading after switching from registration, preventing input into an outgoing animated form.

Actual checks: **26 backend, 29 frontend and 11 existing browser tests passed** after the renderer fix. The additional gallery test was then rerun separately after correcting its form-transition wait: **1 passed in 2.9 minutes**, runner exit **0**. Thus 67 tests passed across the regression and targeted capture runs; this is not a claim of one combined 67-test run. ESLint and the Docker production build passed. Earlier failed capture runs are retained locally alongside the final logs in `artifacts/logs/`.

All six replacement images have different SHA-256 digests from the pre-gold UI in commit `65e20c3`, and all nine previously tracked PNGs differ from `8061235`. Visual comparison confirms the changed metallic buttons, gold navigation/icons/rings/typography and reflective meter trim. README image links carry a gallery version to refresh cached previews. The new workflow is reproducible through the guarded `scripts/gallery.sh` runner documented in the README.

The original development database retains **180 readings and two users**, with fingerprint `51789b9c565aba49392dd67246f92437`. Backend source, API contracts, business logic, dependencies and Compose configuration were unchanged. All database volumes were preserved. The owner explicitly authorized the screenshot/source commit and normal push to the existing GitHub `main`; no assessment email is authorized or sent.

## Bright metallic gold update

The current UI uses the requested polished yellow-gold gradient: `linear-gradient(115deg, #B8860B 0%, #FFD700 25%, #FFF8B0 48%, #FFDF00 65%, #C99700 100%)`. Emerald and midnight navy backgrounds remain. Metallic primary buttons use inset highlights, bronze depth, a moving reflection band and tiny twinkles. Navigation, branding, avatars, selected report tabs, statistic/slot icons, progress rings and focus indicators share the gold treatment. Error and destructive controls remain red.

Gold text uses the deeper `#996515` on light surfaces and bright `#FFD700` on dark surfaces. Button labels remain dark across the entire reflective gradient. Decorative particles use only transform/opacity animation; illustration visibility and document visibility pause them. Reduced-motion preferences disable the shine, particle drift and star twinkle.

The existing 3D model now has a polished metal shell/trim, screen bezel, button, strip collar and floating gold polyhedron. A local Three.js RoomEnvironment and PMREM map provide real studio reflections, with explicit texture/environment cleanup. The ceramic face, decorative heartbeat and red blood drop remain. The SVG fallback follows the same gold finish and retains a red drop. No new packages, external HDR assets or backend changes were needed.

The browser suite includes an additional gold palette/shine/focus regression and checks document overflow at 320, 768 and 1440 pixels. The software-WebGL test allows 30 seconds for the first dashboard paint while SwiftShader compiles reflective materials; ordinary workflow assertions keep their original 10-second limit. It also reports page errors or browser crashes on failure. The first gold run passed 65 tests and failed this dedicated test's initial 10-second dashboard wait; its log is retained locally as `artifacts/logs/gold-theme.log`.

Final gold verification (10 December 2026): **26 backend + 29 frontend + 11 browser tests = 66 passed**, with no failed tests, retries or browser errors in the final run; runner exit **0**. ESLint, backend syntax checks and the production frontend build passed. The browser portion completed in **3.4 minutes**. Light/dark Axe checks and all nine screenshots were regenerated and reviewed, including actual reflective geometry in login and both desktop themes. The full final log is retained locally as `artifacts/logs/gold-theme-verified.log`.

The deployed frontend was separately opened in Chromium through the actual running frontend service: gold styling matched, no page errors occurred and the API proxy health endpoint returned **HTTP 200**. Frontend, backend and PostgreSQL were healthy. The original database still contained **180 readings and two users**, with the unchanged reading fingerprint `51789b9c565aba49392dd67246f92437`. Only the frontend was recreated. No application data, persistent volumes, backend logic, dependencies or API contracts were changed. Temporary browser/test runners were removed and the isolated test database stopped after verification. No commits or pushes were made, following the owner's latest instruction.

The lazy scene vendor chunk is now approximately **935 kB / 251 kB gzip**. Its existing Vite size warning remains; the production build succeeds. Software rendering needs additional startup time for reflective shader compilation. Physical mobile GPU profiling, Safari/Firefox and a manual screen-reader audit remain outside this verification.

The verification record below documents the earlier Sweety 2.0 release.

10 December 2026, India. The existing application was redesigned in place. Server code, migrations, API contracts, Redis/BullMQ behavior, authentication security and Compose configuration were preserved.

## What changed

- Emerald and navy navigation, layered cards, soft gradients, serif accents, redesigned branding and a personalized hero.
- Login/registration split layout, password visibility controls, request feedback and animated transitions.
- Real selected-day progress, four illustrated add/edit slot cards, animated report statistics, themed Recharts tooltips/legends and an improved reading journal.
- Desktop navigation can collapse without hiding the Sign out label. Mobile navigation uses a modal drawer with keyboard focus containment.
- Doctors have an assigned-patient selector, profile details and visible read-only indicators; no reading mutation controls.
- Light/dark themes follow the system initially and persist explicit preferences. Forms, dialogs, charts, navigation and empty/loading/error states share theme tokens.

## Sign-out behavior

Both roles receive the required **Signing out?** confirmation and exact saved-readings reassurance. Stay logged in and Escape dismiss it without an API write. Only Yes, sign out invokes the existing logout endpoint. A synchronous request guard prevents repeated requests, and dismissal is blocked while pending. Failure remains visible and permits retry. Success returns to the existing login screen.

The shared native dialog provides focus trapping/restoration, backdrop blur and entrance/exit animation. Reading forms explicitly focus the glucose field. During a closing transition the dialog becomes inert, preventing a cancellation/confirmation race.

## 3D and motion design

The glucose meter is a custom beveled/extruded mesh with a textured screen, cylinder button and test strip; the blood drop uses lathe geometry. It displays a decorative heartbeat line, never a fabricated glucose value. No remote models, environment maps or fonts are needed.

React Three Fiber/Three.js load through a separate dynamic import only after the illustration enters view and WebGL2 is available. After its first appearance, the canvas remains mounted to avoid context churn when scrolling or changing the theme. Demand rendering caps floating motion at 30 invalidations per second and pixel ratio at 1.5. Off-screen/background/reduced-motion states stop the animation interval. A retained drawing buffer preserves the static frame. Unsupported WebGL and render failures use a static SVG fallback.

Motion respects the device preference through MotionConfig and useReducedMotion. CSS also reduces transitions, tilt, progress and decorative movement. Numerical counters use only actual report values; empty glucose statistics remain dashes. The selected-day progress and slots use a daily report independently of the chosen summary period.

## Verification record

| Check | Result |
| --- | --- |
| Backend integration tests | 26 passed; security, CRUD, validation, reports and doctor isolation retained |
| Frontend unit/component tests | 29 passed, including six sign-out/theme regressions |
| Final browser suite | **10 passed** in 2.5 minutes, including actual software-WebGL rendering in both themes |
| Complete final run | **65 passed**, no failures or retries; Docker runner exit **0** |
| ESLint and backend syntax checks | Passed |
| Production frontend | Built successfully |
| Application dependency audit | Zero vulnerabilities reported |
| Original data | 180 readings and one user; unchanged fingerprint `51789b9c565aba49392dd67246f92437` |

All commands ran in Docker. No host npm dependencies or application runtimes were installed. No database volumes were deleted.

The complete final log is retained locally in `artifacts/logs/redesign-release.log` (ignored generated output). The frontend, backend and PostgreSQL core services are healthy, and the frontend API proxy returned HTTP 200 with the database connected. The isolated test database and temporary inspection containers were stopped after verification.

Browser coverage retains the original four workflows and adds patient/doctor confirmation cancellation, focus cycling/restoration, Escape, retry, pending-request guards, mobile drawer behavior, both themes, system preference, password visibility, reduced motion, unavailable WebGL, no eager scene requests in fallback mode, and actual WebGL pixel rendering. Axe checks cover selected login, dashboard, reading dialog, sign-out and mobile doctor states. Scans wait for finite entrance animations to settle rather than measuring translucent intermediate frames.

Most browser workflows deliberately disable WebGL to exercise the supported fallback efficiently. One dedicated browser enables SwiftShader to render the actual geometry in light/dark themes and capture the 3D screenshots. This avoids repeatedly compiling software-GPU scenes during unrelated authentication/CRUD tests. Retries are disabled.

Reproduce the complete suite:

```sh
docker compose --profile test run --build --rm test
```

## Issues caught during verification

- Restored UTF-8 punctuation after a PowerShell edit corrupted older browser selector strings.
- Kept the sign-out label visible in collapsed navigation and guarded cancellation during the exit animation.
- Restored modal focus to the surviving mobile menu trigger when a drawer action removes its original button.
- Centered progress-ring text after an overly broad hero selector changed its layout.
- Retained the mounted 3D scene and its last frame across visibility/theme transitions.
- Separated software WebGL verification from other browser workflows and waited for finite animations before contrast scans.
- Normalized scroll/focus before screenshots and used viewport captures for the dark WebGL overview and native dialogs, avoiding headless Chrome capture artifacts in fixed/composited layers.

## Screenshots and limits

The six original screenshot names are refreshed; additional dark-dashboard, sign-out and mobile-doctor captures are included in `artifacts/screenshots/`. They show the real application with synthetic data. Actual WebGL and the supported static fallback are both exercised; no mockups replace the application.

| Screenshot | Content |
| --- | --- |
| `01-login.png` | Split-screen login with actual 3D geometry |
| `02-dashboard.png` | Light dashboard, actual 3D meter and seeded daily readings |
| `03-previous-month.png` | Previous-calendar-month summary and chart |
| `04-validation.png` | Real full-day validation error in the reading dialog |
| `05-mobile.png` | Responsive patient journal at 390 pixels |
| `06-doctor.png` | Assigned-patient reports with read-only controls |
| `07-dark-dashboard.png` | Dark overview with actual 3D geometry |
| `08-signout-confirmation.png` | Required confirmation with backdrop blur |
| `09-mobile-doctor-dark.png` | Dark mobile doctor workspace |

All nine final captures were opened and reviewed individually.

The lazy scene vendor chunk is about **933 kB / 250 kB gzip**. Vite reports its standard 500-kB chunk warning; the build succeeds and the chunk is absent from initial HTML preloads. Further 3D bundle/quality optimization is a possible improvement, rather than hiding the warning. Software WebGL can be expensive, so general workflow tests use the fallback. Physical-device GPU benchmarks, Safari/Firefox and a manual screen-reader audit were not performed.

The prior [security audit](../FINAL_AUDIT.md) still applies, including disclosed upstream image findings and public-production limitations. This redesign does not certify zero image vulnerabilities. Publication and the assessment email remain subject to owner approval.
