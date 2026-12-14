# Hayklor 2.3.0 tests
Run from tests with Node 20 or later. These packages are for development only.
```sh
npm install
npm test
npm install --no-save playwright
npx playwright install chromium
node run-chromium.cjs ../www
node mobile.cjs ../www
node guide.cjs ../www
node locales.cjs ../www
node language-switch.cjs ../www
node upgrade.cjs /path/to/2.2.0/www ../www
node compatibility.cjs /path/to/2.2.0/www ../www
node release.cjs ../www
python verify-alarms.py /path/to/Hayklor-2.3.0.apk
```
Set CHROME_CHANNEL=chrome to run the Chromium scripts against an installed Chrome. Pass a second argument to mobile.cjs or guide.cjs to capture screenshots.
suite.js injects test-only hooks into a copy of the app in memory. The runner can use jsdom or an isolated Chromium iframe per boot with separate storage and clocks. The v2.3.0 release checks used the Chromium runner. The mobile, guide, locales, language-switch and upgrade tests run the unmodified assets.
last-results.json contains individual regression results. The other tests have separate execution logs.


The locales test emulates mobile devices offline with seven supported regional settings and one unsupported locale. It checks the tour, mobile layout, saved choices, direction, user task names and scheduled reminder strings. The language-switch test checks pack keys, numbered substitutions, script requests and timers across repeated changes in one browser session. These tests do not perform an Android install.

The release test opens task details, archive and restore, an early-close preview, 60 cycles of reports and an imported backup with rollback in each language. The compatibility test takes a real 2.2.0 export through 2.3.0 and checks the rotation mask sent to Android. The main suite includes 180 simulated cycles, aggregation and partial-write failures. verify-alarms.py is a small test harness specific to the binary distribution. It reads DEX instructions and runs them against in-memory clock, preference, alarm and notification models. It does not verify ART installation or real hardware notification delivery.
