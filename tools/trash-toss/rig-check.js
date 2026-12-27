/* Character rig: every limb keeps its bone lengths in every pose, elbows and knees bend the anatomical
 * way, and hands land on what they hold (the thrown object, files, planks, cart, broom).
 * node tools/trash-toss/rig-check.js
 *
 * Sweeps every role (actors at rest, walking, holding, pushing, overhead, sweeping, carrying; waiting players)
 * and the thrower through aiming, charging at several powers and the whole release, for each wind class and
 * thrower scale, at 60 Hz.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../../js/games/trash-toss/rules.js');
const ctx = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (target, key) => key in target ? target[key] : () => {} });
const canvas = { getContext: () => ctx, getBoundingClientRect: () => ({ width: 960, height: 540, top: 0, left: 0 }), parentElement: { clientWidth: 960, style: { setProperty() {} }, classList: { toggle() {} } } };
const window = { TrashTossRules: R, innerWidth: 1280, innerHeight: 900, devicePixelRatio: 1, matchMedia: () => ({ matches: false }) };
for (const file of ['street', 'view']) vm.runInNewContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/' + file + '.js'), 'utf8'), { window });
const { rig } = window.TrashTossView.create(canvas);
const { BONES } = rig, EPS = 1e-6;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Canvas y points down: the elbow sits where the forearm folds toward the front (cross < 0 from root to end),
// the knee bends forward (cross > 0). A straight limb (cross ~ 0) is allowed.
const cross = (root, joint, end) => (joint[0] - root[0]) * (end[1] - joint[1]) - (joint[1] - root[1]) * (end[0] - joint[0]);
let frames = 0;
function check(label, bones) {
    frames++;
    for (const [side, root, joint, end, a, b, sign] of [
        ['near arm', bones.shoulderNear, bones.elbowNear, bones.handNear, BONES.upperArm, BONES.forearm, -1],
        ['far arm', bones.shoulderFar, bones.elbowFar, bones.handFar, BONES.upperArm, BONES.forearm, -1],
        ['near leg', bones.hipNear, bones.kneeNear, bones.ankleNear, BONES.thigh, BONES.shin, 1],
        ['far leg', bones.hipFar, bones.kneeFar, bones.ankleFar, BONES.thigh, BONES.shin, 1],
    ]) {
        assert.ok(Math.abs(dist(root, joint) - a) < 1e-6, label + ' ' + side + ': upper bone ' + dist(root, joint));
        assert.ok(Math.abs(dist(joint, end) - b) < 1e-6, label + ' ' + side + ': lower bone ' + dist(joint, end));
        assert.ok(cross(root, joint, end) * sign >= -EPS * 1e3, label + ' ' + side + ': bends the wrong way');
    }
}
// Every hand that has a target in reach lands on it exactly (props and the held object).
function reaches(label, bones, which, tolerance = 1e-6) {
    const target = bones.targets[which], hand = bones[which], shoulder = bones[which === 'handNear' ? 'shoulderNear' : 'shoulderFar'];
    if (dist(shoulder, target) <= BONES.upperArm + BONES.forearm - .01) assert.ok(dist(hand, target) < tolerance, label + ' ' + which + ' misses its target by ' + dist(hand, target));
    else assert.fail(label + ' ' + which + ' target out of reach (' + dist(shoulder, target).toFixed(1) + ')');
}
// Actors and waiting players.
const looks = rig.roles;
for (const role of looks) for (let t = 0; t < 4; t += 1 / 60) {
    const variants = [{ id: role, x: 0 }, { id: role, x: 0, working: true }, { id: role, x: 0, carrying: true }, { id: role, x: 0, umbrella: true }, { role, x: 0, waiting: true, player: 1 }];
    // Struck (hit reaction): knocked back mid-recoil, still holding what they carry.
    for (const react of [.05, .12, .3, .7, 1.1]) variants.push({ id: role, x: 0, react }, { id: role, x: 0, react, umbrella: true });
    for (const box of variants) {
        if (box.umbrella && role === 'chaser') continue;   // nobody runs after a truck holding an umbrella up
        const bones = rig.skeleton(box, t);
        check(role + JSON.stringify(Object.keys(box)), bones);
        if (bones.pose !== 'rest') reaches(role + ' ' + bones.pose, bones, 'handNear');
        if (['hold', 'overhead', 'push'].includes(bones.pose) || box.umbrella) reaches(role + ' ' + bones.pose + (box.umbrella ? ' umbrella' : ''), bones, 'handFar');
    }
}
// Throwers: every scene (thrower scale), wind class, aim, charge sweep and full release.
for (const id of Object.keys(R.SCENES)) {
    const layout = R.SCENES[id];
    for (const windClass of ['light', 'normal', 'heavy']) {
        const item = layout.items.find(key => R.ITEMS[key].wind === windClass);
        if (!item) continue;
        const scene = { ...R.scenario({ scene: id }, 1, 42), item, grams: R.ITEMS[item].grams };
        const base = { scene, angle: 50, ball: null, practice: true };
        const runs = [];
        for (let t = 0; t < 1.5; t += 1 / 60) runs.push(['aim', { ...base, time: t, aiming: true, charging: false, power: 0 }]);
        for (let p = 0; p <= 100; p += 2) runs.push(['charge ' + p, { ...base, time: 3 + p / 37, aiming: true, charging: true, power: p }]);
        for (const angle of [15, 45, 80]) for (let e = 0; e < 1.2; e += 1 / 60) runs.push(['release ' + angle + '° +' + e.toFixed(2), { ...base, angle, time: 10 + e, aiming: false, charging: false, power: 100, releaseAt: 10 }]);
        for (const [label, model] of runs) {
            const motion = rig.throwingPose(model, layout.thrower);
            const bones = rig.skeleton({ role: layout.thrower, x: 0, player: 0 }, model.time, motion);
            const name = id + '/' + windClass + ' ' + label;
            check(name, bones);
            // While the object is held (aiming and charging), the near hand is on it, and both hands for heavy objects.
            if (model.aiming) {
                reaches(name, bones, 'handNear');
                if (motion.twoHand) reaches(name, bones, 'handFar');
            }
        }
    }
}
console.log('PASS: ' + frames + ' frames across ' + looks.length + ' roles and six throwers: fixed bone lengths (arm ' +
    BONES.upperArm + '+' + BONES.forearm + ', leg ' + BONES.thigh + '+' + BONES.shin + '), anatomical elbows and knees, hands on every held prop and object, also while knocked back by a hit.');
