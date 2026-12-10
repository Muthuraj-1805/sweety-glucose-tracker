# Sweety 2.0 redesign verification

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
