/* Darts: from a gesture to where the dart lands. Pure and rendering-free: gesture samples → analyseGesture →
 * computeThrow → computeImpact → scoreAt, and the way between (dartPosAt, sampleTrajectory). The game draws it,
 * a CPU throws through it (cpu-gesture.js), and the checks measure it. */
(function (root, factory) {
    'use strict';
    var api = factory(typeof module === 'object' && module.exports ? require('./rules.js') : root.DartsRules);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.DartsPhysics = api;
})(typeof window === 'object' ? window : globalThis, function (Rules) {
    'use strict';
    function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

    // =================================================================
    // TUNING — every feel knob lives here. Nothing below should hide a
    // magic number; tweak these after playtesting.
    // World units are millimetres; the board faces the player at +Z and
    // the hand throws from (0, handYOffset, 0) just below board centre.
    // =================================================================

    var TUNING = {
        // --- gesture sampling / release analysis ---
        smoothing: 0.35,          // EMA factor applied to the raw samples (0 = none, 1 = instant). Tames sensor noise.
        releaseWindowMs: 110,     // the final slice of the gesture used to estimate the release tangent (NOT just the last 2 samples)
        releaseRecencyBias: 2.0,  // >1 weights samples nearer the release moment more heavily within the window
        minGestureMs: 55,         // flicks shorter than this read as a tap → ignored (no throw)
        minReleaseSpeed: 150,     // logical px/s; a release slower than this is "too soft" → ignored
        maxReleaseSpeed: 3200,    // clamp absurd flings so one jerky sample can't launch a rocket
        minUpSpeed: 130,          // logical px/s; the release must be heading UP by at least this. A flat / downward flick is "throwing at the floor" → rejected, so only upward throws exist (and only they set the extremes).

        // --- gesture (logical px) → world velocity (mm/s) ---
        // Samples are normalised to the canvas' logical space (see fieldDelta), so the same
        // physical swipe throws the same on any screen size. These scales turn that gesture
        // velocity into the dart's lateral / vertical launch velocity.
        // EQUAL sensitivity on both axes: the same finger speed sideways or upward tilts the
        // throw by the same angle (aimScaleX === aimScaleY). These are scaled to ~75% of the
        // earlier pass to TIGHTEN the whole reachable area; with the loft weaker against
        // gravity the natural flick also sits a little below the bull, which reads lower
        // overall. Raise both together to widen the spread; use handYOffset to move the
        // centre up/down. Board scoring radius is 170 mm.
        aimScaleX: 1.57,          // world mm/s of launch velocity per logical px/s of release motion — lateral
        aimScaleY: 1.40,          // world mm/s of launch velocity per logical px/s of release motion — vertical (kept equal to X on purpose)
        pitchOffsetDeg: -0.5,        // rotate the final launch direction: + = up, - = down (degrees, clamped to ±30). Preserves gesture mapping/speed; camera and release height stay fixed.

        // --- forward throw / tempo (the compressed "power") ---
        boardDistance: 2370,      // mm from the hand to the board plane along +Z
        baseForward: 12600,       // mm/s forward launch speed at tempo 1.0 (board reached in boardDistance/baseForward ≈ 0.24 s). Higher speed = flatter arc (drop ∝ 1/v²); the aimScales were scaled up by the same factor so the landing mapping is unchanged.
        refReleaseSpeed: 700,     // logical px/s release speed that maps to tempo 1.0
        tempoSensitivity: 0.15,   // how strongly flick speed shifts tempo. Low = compressed, so pace barely changes the flight time → aim stays predictable.
        tempoMin: 0.90,           // tempo floor  (≈ slow throw)
        tempoMax: 1.10,           // tempo ceiling (≈ fast throw)

        // --- ballistics after release (kept deliberately simple) ---
        gravity: 4900,            // mm/s² downward (artistic). The arc now comes mostly from the finite throw SPEED (baseForward): a faster dart drops less (drop ∝ 1/v²), which is the physically honest way to flatten the parabola, so leave gravity constant and flatten via baseForward instead.
        handYOffset: -272,        // mm; release height relative to board centre. Lower = the same flick lands lower. (Lowered to absorb the smaller drop once the throw got faster, so the aim centre stays where it was.)

        // --- determinism escape hatch (future). Keep 0 for a fully repeatable prototype. ---
        releaseNoise: 0,          // optional ± mm/s of white noise added to launch velocity. 0 = identical gesture → identical throw.

        // --- board geometry (standard dartboard, mm radii) ---
        boardRadiusMM: 170,       // outer edge of the scoring (double) ring
        rInnerBull: 6.35,         // 50
        rOuterBull: 15.9,         // 25
        rTripleInner: 99,
        rTripleOuter: 107,
        rDoubleInner: 162,
        rDoubleOuter: 170,

        // --- pseudo-3D camera / projection ---
        // viewFocal is the RELATIVE VIEW SIZE (a focal length, px): bigger = everything looks
        // larger (zoom in). On-screen scale at a world depth d is viewFocal / d, so:
        //   • board / numbers / dart TIP (end) live at the board plane → size ∝ viewFocal/(boardDistance+camBack): BOTH distance and view size shrink/grow them.
        //   • dart START (the hand, at the camera's own distance camBack) → size ∝ viewFocal/camBack: only the view size, never the board distance.
        // So moving the board farther now genuinely makes it look smaller. (~4050 keeps the board near its current on-screen size at the current distance.)
        viewFocal: 3150,          // relative view size / focal length (px)
        camBack: 2500,            // mm the camera sits behind the hand (controls how much near things loom)
        camY: 0,                  // camera height in world Y (0 = level with board centre / the bull)
        camDollyFrac: 0.6,        // FRACTION of the way to the board the camera travels by impact, tracking the dart. Scales with distance (a far board still "walks in" strongly). 0 = static camera. The trajectory behind the camera is clipped, so this can exceed camBack safely.
        camDollyMinDistance: 4200, // only dolly when the board is at least this far; nearer than this it reads fine with a static view. (The default boardDistance is below this → no dolly.)
        dartLoomMax: 2.2,         // how much bigger than the board-plane size the dart may get as it nears the camera (its "loom"). Capped like this, the dart keeps the SAME size relative to the board at any distance — a far board gives a proportionally smaller launch dart, not a giant one. (2.2 ≈ the default look.)
        boardCenterX: 240,        // board centre on the canvas (logical px)
        boardCenterY: 250,

        // --- flight / pacing ---
        flightSpeedScale: 1.0,    // 1 = real time; <1 slows the flight down for inspection
        resultHoldSec: 0.9,       // how long the landed result lingers before a fresh dart is ready
        earlyMissDropMM: 210,     // a dart that is already DESCENDING and has fallen below −this (well under the board) can't recover → end the flight early and show the miss, instead of flying/dollying the whole way. Set huge to disable.
        stuckMaxRadiusMM: 480,    // don't stick a dart in the board farther than this from centre; a clear off-board miss just shows the text (no stray mark)
        maxStuckDarts: 6,         // how many landed darts stay stuck in the board
        trajShowSec: 1.4,         // how long the committed flight path stays drawn after landing

        debug: false,             // D toggles the practice/debug visualisation
    };

    // =================================================================
    // Gesture analysis  (pure — no rendering, no globals beyond TUNING)
    //
    // Input: samples [{ t (s), x, y (logical px, y up-positive, first = {0,0,0}) }].
    // Output: a smoothed path + a recency-weighted release velocity over the final
    // window, plus validity. We deliberately AVOID using only the last sample pair:
    // pointer/touch jitter would make that unstable.
    // =================================================================

    function analyseGesture(samples) {
        var n = samples.length;
        if (n < 2) return { valid: false, reason: 'short', samples: samples, smoothed: samples };

        var dur = samples[n - 1].t - samples[0].t;

        // 1) EMA-smooth the raw path (used for both the release velocity and the debug draw).
        var a = TUNING.smoothing;
        var sm = new Array(n);
        var sx = samples[0].x, sy = samples[0].y;
        for (var i = 0; i < n; i++) {
            if (i === 0) { sx = samples[0].x; sy = samples[0].y; }
            else { sx += a * (samples[i].x - sx); sy += a * (samples[i].y - sy); }
            sm[i] = { t: samples[i].t, x: sx, y: sy };
        }

        // 2) Recency-weighted velocity over the final releaseWindowMs. Each consecutive
        // pair contributes its instantaneous velocity, weighted by how close it sits to
        // the release moment (releaseRecencyBias) and by its own dt.
        var endT = sm[n - 1].t;
        var winStart = endT - TUNING.releaseWindowMs / 1000;
        var span = endT - winStart || 1;
        var vx = 0, vy = 0, wsum = 0, used = 0;
        for (var j = 1; j < n; j++) {
            if (sm[j].t < winStart) continue;
            var dt = sm[j].t - sm[j - 1].t;
            if (dt <= 0) continue;
            var ivx = (sm[j].x - sm[j - 1].x) / dt;
            var ivy = (sm[j].y - sm[j - 1].y) / dt;
            var recency = (sm[j].t - winStart) / span;          // 0 at window start → 1 at release
            var w = Math.pow(clamp(recency, 0, 1), TUNING.releaseRecencyBias) * dt;
            vx += ivx * w; vy += ivy * w; wsum += w; used++;
        }

        // 3) Fallback if the window held too little (a very brief flick on a slow pointer):
        // use the last few samples so we still get a stable tangent, never a lone pair.
        if (wsum <= 0 || used < 1) {
            var k = Math.max(0, n - 4);
            var ddt = sm[n - 1].t - sm[k].t;
            if (ddt <= 0) return { valid: false, reason: 'short', dur: dur, samples: samples, smoothed: sm };
            vx = (sm[n - 1].x - sm[k].x) / ddt;
            vy = (sm[n - 1].y - sm[k].y) / ddt;
            winStart = sm[k].t;
        } else {
            vx /= wsum; vy /= wsum;
        }

        var speed = Math.hypot(vx, vy);
        var reason = null;
        if (dur * 1000 < TUNING.minGestureMs) reason = 'short';
        else if (speed < TUNING.minReleaseSpeed) reason = 'soft';
        else if (vy < TUNING.minUpSpeed) reason = 'down';   // flat / downward release → not a real (upward) throw

        return {
            valid: !reason,
            reason: reason,
            dur: dur,
            releaseVel: { x: vx, y: vy },
            speed: speed,
            winStart: winStart,
            samples: samples,
            smoothed: sm,
        };
    }

    // Map a valid gesture analysis to a world-space throw. Forward (Z) velocity is a
    // COMPRESSED function of flick speed (tempo); lateral/vertical velocity come straight
    // from the release tangent. No randomness unless releaseNoise is set.
    function computeThrow(an) {
        var T = TUNING;
        var tempo = 1 + (an.speed / T.refReleaseSpeed - 1) * T.tempoSensitivity;
        tempo = clamp(tempo, T.tempoMin, T.tempoMax);
        var capped = Math.min(an.speed, T.maxReleaseSpeed) / (an.speed || 1);
        var vx = an.releaseVel.x * capped * T.aimScaleX;
        var vy = an.releaseVel.y * capped * T.aimScaleY;
        var vz = T.baseForward * tempo;
        if (T.releaseNoise > 0) {   // kept off by default → deterministic
            vx += (Math.random() * 2 - 1) * T.releaseNoise;
            vy += (Math.random() * 2 - 1) * T.releaseNoise;
        }
        // Apply a fixed pitch to the complete gesture-derived velocity, like tilting
        // the throwing frame without moving the camera. A rigid rotation preserves
        // speed and angular relationships between gestures; 0 keeps the original throw.
        var pitch = clamp(T.pitchOffsetDeg, -30, 30) * Math.PI / 180;
        if (pitch !== 0) {
            var originalVy = vy, cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
            vy = originalVy * cosPitch + vz * sinPitch;
            vz = vz * cosPitch - originalVy * sinPitch;
        }
        return { pos: { x: 0, y: T.handYOffset, z: 0 }, vel: { x: vx, y: vy, z: vz }, tempo: tempo };
    }

    // =================================================================
    // Ballistics  (pure)
    // =================================================================

    function dartPosAt(th, time) {
        return {
            x: th.pos.x + th.vel.x * time,
            y: th.pos.y + th.vel.y * time - 0.5 * TUNING.gravity * time * time,
            z: th.pos.z + th.vel.z * time,
        };
    }
    // Exact board-plane impact (closed form — z is linear in time since there's no drag).
    function computeImpact(th) {
        var tHit = TUNING.boardDistance / th.vel.z;
        var p = dartPosAt(th, tHit);
        return { x: p.x, y: p.y, t: tHit };
    }
    // Sample the flight into a 3D polyline for drawing + the debug side/top views.
    function sampleTrajectory(th, tHit) {
        var pts = [], steps = 28;
        for (var i = 0; i <= steps; i++) {
            pts.push(dartPosAt(th, tHit * i / steps));
        }
        return pts;
    }

    // =================================================================
    // Scoring (standard board)  (pure)
    // =================================================================

    function scoreAt(bx, by) {
        return Rules.scoreAt(bx, by, TUNING);
    }

    return { TUNING: TUNING, analyseGesture: analyseGesture, computeThrow: computeThrow, dartPosAt: dartPosAt,
        computeImpact: computeImpact, sampleTrajectory: sampleTrajectory, scoreAt: scoreAt };
});
