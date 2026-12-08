// The CI test manifest: every automated check, which runner group it needs, and
// roughly how long it takes (ms, measured). tools/ci/run.mjs reads this to split a
// group across parallel CI machines (longest-first onto the least-loaded shard) and
// to run several checks at once on each machine.
//
// Groups
//   node      plain Node checks (no browser, no emulator)
//   browser   real headless Chrome; '$CHROME' is replaced with its path
//   firestore / database / analytics   need a Firebase emulator (see the workflow)
//
// quarantined: failing already before CI existed, for reasons unrelated to the
// change that introduced CI. They still run and report, but don't fail the job;
// the runner says so when one starts passing again, so it can be released.
//
// Not listed on purpose (see EXCLUDED below): live-site smoke tests, calibration /
// benchmark / search tools, checks that need a manually started browser, and
// comparisons against historical commits that aren't in this repository.

const quarantine = 'Failing before CI was introduced (stale expectations); fix or re-baseline, then drop the flag.';

export const CHECKS = [
    // ---- node ---------------------------------------------------------------
    { group: 'node', ms: 112300, cmd: ['tools/tangle/feel-check.cjs'] },
    { group: 'node', ms: 79500, cmd: ['tools/tangle/regression.cjs'] },
    { group: 'node', ms: 79500, cmd: ['tools/unshackle/classic-check.js'] },
    { group: 'node', ms: 71000, cmd: ['tools/tangle/sliding-check.cjs'] },
    { group: 'node', ms: 49900, cmd: ['tools/sumbreak/generator-check.js'] },
    { group: 'node', ms: 43300, cmd: ['tools/trash-toss/rules-check.js'] },
    { group: 'node', ms: 25900, cmd: ['tools/tangle/release-check.cjs'] },
    { group: 'node', ms: 18600, cmd: ['tools/tangle/generator-check.cjs'] },
    { group: 'node', ms: 10100, cmd: ['tools/impressions/room-check.js'] },
    { group: 'node', ms: 2800, cmd: ['tools/sumbreak/reasoning-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/darts/rules-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/darts/cpu-difficulty-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/darts/cpu-physics-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/darts/online-cpu-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/beam-room-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/rune-room-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/rtdb-room-check.js'] },
    { group: 'node', ms: 2000, cmd: ['tools/impressions/analytics-tools-check.js'] },
    { group: 'node', ms: 1800, cmd: ['tools/impressions/analytics-check.js'] },
    { group: 'node', ms: 1700, cmd: ['tools/auth-startup-audit.js'] },
    { group: 'node', ms: 1500, cmd: ['tools/trash-toss/session-check.js'] },
    { group: 'node', ms: 1500, cmd: ['tools/trash-toss/view-check.js'] },
    { group: 'node', ms: 1400, cmd: ['tools/trash-toss/cpu-check.js'] },
    { group: 'node', ms: 1300, cmd: ['tools/impressions/focused-check.js'] },
    { group: 'node', ms: 1100, cmd: ['tools/impressions/color-variants-check.js'] },
    { group: 'node', ms: 900, cmd: ['tools/sumbreak/solver-check.js'] },
    { group: 'node', ms: 700, cmd: ['tools/darts/room-check.js'] },
    { group: 'node', ms: 700, cmd: ['tools/impressions/pitch-initialization-check.js'] },
    { group: 'node', ms: 600, cmd: ['tools/impressions/quantity-groups-check.js'] },
    { group: 'node', ms: 500, cmd: ['tools/impressions/progression-check.js'] },
    { group: 'node', ms: 500, cmd: ['tools/impressions/recovery-check.cjs'] },
    { group: 'node', ms: 400, cmd: ['tools/birthday-check.js'] },
    { group: 'node', ms: 400, cmd: ['tools/impressions/pitch-variations-check.js'] },
    { group: 'node', ms: 400, cmd: ['tools/sumbreak/rules-check.js'] },
    { group: 'node', ms: 300, cmd: ['tools/darts/cpu-strategy-check.js'] },
    { group: 'node', ms: 300, cmd: ['tools/impressions/quantity-check.js'] },
    { group: 'node', ms: 300, cmd: ['tools/trash-toss/room-check.js'] },
    { group: 'node', ms: 200, cmd: ['tools/impressions/playtest-check.js'] },
    { group: 'node', ms: 200, cmd: ['tools/impressions/rematch-ux-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/darts/hud-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/impressions/color-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/impressions/color-map-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/impressions/pitch-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/room-traffic-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/rooms-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/trash-toss/actors-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/darts/feedback-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/darts/opening-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/impressions/audio-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/notifications-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/room-cleanup-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/room-entry-check.js'] },
    { group: 'node', ms: 100, cmd: ['tools/tangle/contact-check.cjs'] },
    { group: 'node', ms: 300, cmd: ['tools/ci/pages-check.mjs'] },
    { group: 'node', ms: 1200, cmd: ['tools/impressions/cpu-check.js'], quarantined: quarantine },
    { group: 'node', ms: 1100, cmd: ['tools/impressions/challenge-check.js'], quarantined: quarantine },
    { group: 'node', ms: 500, cmd: ['tools/impressions/ux-check.js'], quarantined: quarantine },
    { group: 'node', ms: 300, cmd: ['tools/impressions/color-v4-check.js'], quarantined: quarantine },
    { group: 'node', ms: 300, cmd: ['tools/impressions/flow-check.js'], quarantined: quarantine },
    { group: 'node', ms: 300, cmd: ['tools/impressions/ranking-check.js'], quarantined: quarantine },
    { group: 'node', ms: 5000, cmd: ['tools/unshackle/free-check.js'], quarantined: quarantine },
    { group: 'node', ms: 5000, cmd: ['tools/unshackle/match-check.js'], quarantined: quarantine },

    // ---- browser (headless Chrome) -------------------------------------------
    // Estimates until CI timings replace them; each check starts its own server and
    // Chrome profile, so several run side by side safely.
    { group: 'browser', ms: 120000, cmd: ['tools/tangle/browser-check.cjs', '$CHROME'] },
    { group: 'browser', ms: 60000, cmd: ['tools/sumbreak/browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 60000, cmd: ['tools/tangle/launcher-check.cjs', '$CHROME'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--analytics'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--analytics', '--disable-recorder'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--analytics', '--throw-recorder'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--flow'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--ranking'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--recovery'] },
    { group: 'browser', ms: 60000, cmd: ['tools/impressions/online-browser-check.js', '$CHROME', '--rematch'] },
    { group: 'browser', ms: 40000, cmd: ['tools/darts/online-cpu-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--invalid-rtdb'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--account'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--account', '--invalid-rtdb'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts', '--invalid-rtdb'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-cpu'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-cricket-focus'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-desktop'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-guide'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-mobile'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-opening'] },
    { group: 'browser', ms: 40000, cmd: ['tools/rooms-browser-check.js', '$CHROME', '--darts-turn-hit'] },
    { group: 'browser', ms: 30000, cmd: ['tools/feedback-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/announcements-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/birthday-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/birthday-browser-check.js', '$CHROME', '--reduced-motion'] },
    { group: 'browser', ms: 30000, cmd: ['tools/birthday-settings-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/auth-login-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/auth-startup-browser-audit.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/trash-toss/records-browser-check.js', '$CHROME'] },
    { group: 'browser', ms: 30000, cmd: ['tools/trash-toss/render-browser-check.js', '$CHROME'] },

    // ---- Firebase emulators (one CI job each: they share emulator state) -----
    { group: 'firestore', ms: 60000, cmd: ['tools/feedback-rules-check.mjs'] },
    { group: 'firestore', ms: 60000, cmd: ['tools/announcements-rules-check.mjs'] },
    { group: 'database', ms: 60000, cmd: ['tools/room-cleanup-emulator-check.mjs'] },
    { group: 'database', ms: 60000, cmd: ['tools/impressions/rtdb-rules-check.mjs'] },
    { group: 'analytics', ms: 60000, cmd: ['tools/impressions/analytics-emulator-checks.cjs'] },
];

export const EXCLUDED = {
    'tools/impressions/live-smoke.js': 'talks to the live site and real Firebase',
    'tools/impressions/recovery-live.cjs': 'talks to real Firebase',
    'tools/tangle/browser-check.cjs --release --live': 'talks to the live site',
    'tools/trash-toss/online-browser-check.js': 'needs a manually started Chrome on a fixed debugging port and a separate static server',
    'tools/unshackle/input-check.js': 'needs the CDP WebSocket URL of a manually started browser',
    'tools/tangle/coiled-check.cjs': 'compares against historical commits that are not in this repository',
    'tools/tangle/constructive-check.cjs': 'compares against historical commits that are not in this repository',
    'tools/tangle/thickness-check.cjs': 'compares against historical commits that are not in this repository',
    'tools/tangle/drag-check.cjs': 'compares against historical commits that are not in this repository',
    'tools/trash-toss/performance-check.js': 'benchmark (timing-sensitive), not a pass/fail check',
    'tools/trash-toss/network-performance-check.js': 'benchmark, not a pass/fail check',
    'tools/trash-toss/balance-check.js': 'long simulation (~3 min on all cores) that writes a report',
    '*calibrate*, *benchmark*, *simulate*, *search*, analytics/{analyze,export,io}.cjs': 'tools, not checks',
};
