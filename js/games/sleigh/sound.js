/* Sleigh Express: its sounds. `play(name, e, run)` plays one of the game's events (`e` as the run reports it),
 * `drum(run, dt)` keeps the beat of a boss fight; `beamAim` is how long the mech snowman's beam takes to fire. */
window.SleighSound = function (A, beamAim) {
    'use strict';
    // All synthesised (js/shell-core.js): tones and filtered noise, layered and sequenced.
    function later(ms, fn) { setTimeout(fn, ms); }
    function bell(f, vol, dur) { A.tone(f, dur || 0.45, { type: 'sine', volume: vol, detune: 6 }); A.tone(f * 2.76, (dur || 0.45) * 0.35, { type: 'sine', volume: vol * 0.3 }); }
    function jingle(vol) { [0, 55, 120].forEach(ms => later(ms, () => A.noise(0.07, { volume: vol, filter: { type: 'highpass', freq: 6500 } }))); }
    function kick(f, vol, dur) { A.tone(f, dur || 0.2, { type: 'sine', slideTo: f * 0.35, volume: vol }); }
    function snare(vol) { A.noise(0.1, { volume: vol, filter: { type: 'highpass', freq: 1700 } }); A.tone(200, 0.06, { type: 'triangle', volume: vol * 0.5 }); }
    function whoosh(vol, from, to, dur) { A.noise(dur, { volume: vol, attack: dur * 0.4, filter: { type: 'bandpass', freq: from, to } }); }
    function clack(vol) { A.tone(500 + Math.random() * 700, 0.045, { type: 'square', volume: vol, filter: { type: 'bandpass', freq: 1500 } }); A.noise(0.03, { volume: vol * 0.8, filter: { type: 'bandpass', freq: 2200 } }); }
    function brass(notes, vol, dur) { notes.forEach(f => A.tone(f, dur, { type: 'sawtooth', volume: vol, detune: 9, attack: 0.03, filter: { type: 'lowpass', freq: 1400, to: 500 } })); }
    function arpeggio(notes, gap, vol, type) { notes.forEach((f, i) => later(i * gap, () => A.tone(f, 0.16, { type: type || 'triangle', volume: vol }))); }
    // Each boss arrives with its own call.
    const BOSS_CALLS = {
        snowman() { brass([98, 147], 0.07, 0.8); kick(70, 0.2, 0.5); [320, 640].forEach(ms => later(ms, () => A.tone(131, 0.28, { type: 'sawtooth', slideTo: 104, volume: 0.07, filter: { type: 'lowpass', freq: 700 } }))); whoosh(0.06, 300, 1200, 1.2); },
        // A flurry of chirps, then the owl's hoot.
        birds() { for (let i = 0; i < 7; i++) later(i * 70 + Math.random() * 40, () => A.tone(2200 + Math.random() * 1400, 0.08, { type: 'sine', slideTo: 3200 + Math.random() * 800, volume: 0.035 })); later(600, () => { A.tone(392, 0.35, { type: 'sine', volume: 0.07 }); later(380, () => A.tone(349, 0.5, { type: 'sine', volume: 0.07 })); }); },
        // Servos whining up, a few beeps, the jet roaring.
        mechSnowman() { A.tone(180, 0.7, { type: 'square', slideTo: 420, volume: 0.035, filter: { type: 'lowpass', freq: 1300 } }); A.noise(1, { volume: 0.07, attack: 0.25, filter: { type: 'bandpass', freq: 380, to: 1300 } }); kick(60, 0.2, 0.6); later(420, () => arpeggio([880, 660, 1175], 90, 0.04, 'square')); },
        nutcracker() { for (let i = 0; i < 10; i++) later(i * 45, () => snare(0.02 + i * 0.006)); later(480, () => { brass([196, 294], 0.08, 0.5); kick(80, 0.2); }); later(760, () => brass([262, 392], 0.08, 0.6)); },
        bear() { for (let i = 0; i < 8; i++) later(i * (95 - i * 7), () => clack(0.06)); later(560, () => [1046, 784, 880, 659, 698].forEach((f, i) => later(i * 130, () => bell(f, 0.06, 0.35)))); },
        rival() { jingle(0.05); later(150, () => jingle(0.05)); A.tone(65, 0.9, { type: 'sawtooth', slideTo: 98, detune: 20, volume: 0.09, filter: { type: 'lowpass', freq: 500, to: 1200 } }); later(350, () => brass([110, 131, 165], 0.06, 0.9)); },
        dragon() { A.noise(1.3, { volume: 0.2, attack: 0.3, filter: { type: 'bandpass', freq: 500, to: 140 } }); A.tone(82, 1.3, { type: 'sawtooth', slideTo: 52, detune: 30, volume: 0.1, attack: 0.25, filter: { type: 'lowpass', freq: 900, to: 260 } }); later(900, () => [2637, 3136, 3951].forEach((f, i) => later(i * 70, () => A.tone(f, 0.3, { type: 'sine', volume: 0.03 })))); },
        gingerbread() { [1568, 1319, 1568, 2093, 1760, 1568].forEach((f, i) => later(i * 110, () => bell(f, 0.06, 0.25))); later(700, () => jingle(0.05)); },
        // Servos clicking, the squad's chirps gone metallic, a jet's roar.
        mechBirds() { for (let i = 0; i < 6; i++) later(i * 80, () => clack(0.04)); later(520, () => { for (let i = 0; i < 6; i++) later(i * 60, () => A.tone(2000 + Math.random() * 1200, 0.07, { type: 'square', slideTo: 2900, volume: 0.02 })); }); later(950, () => A.noise(0.8, { volume: 0.08, attack: 0.1, filter: { type: 'bandpass', freq: 900, to: 300 } })); },
        // The regiment's drum roll, then hydraulics hissing and a clank.
        mechSoldiers() { for (let i = 0; i < 8; i++) later(i * 45, () => snare(0.02 + i * 0.006)); later(420, () => { A.noise(0.5, { volume: 0.08, filter: { type: 'highpass', freq: 2500 } }); A.tone(160, 0.4, { type: 'square', slideTo: 320, volume: 0.03, filter: { type: 'lowpass', freq: 900 } }); }); later(800, () => { kick(70, 0.18, 0.3); clack(0.06); }); },
        // Cowbells clanging and chains rattling, then a deep snarling growl.
        krampus() { for (let i = 0; i < 6; i++) later(i * 110 + Math.random() * 40, () => { bell(520 + Math.random() * 180, 0.05, 0.3); clack(0.04); }); later(650, () => { A.tone(70, 1.1, { type: 'sawtooth', slideTo: 52, detune: 35, volume: 0.09, attack: 0.08, filter: { type: 'lowpass', freq: 520 } }); A.noise(1, { volume: 0.07, attack: 0.1, filter: { type: 'bandpass', freq: 380, to: 160 } }); }); },
        // A deep rumbling purr, a long low meow, its collar bell.
        // The playful one: a bright meow, a purr and its bell jingling.
        yuleCat() { A.tone(620, 0.5, { type: 'triangle', slideTo: 880, attack: 0.05, volume: 0.05 }); later(260, () => A.tone(900, 0.4, { type: 'triangle', slideTo: 520, volume: 0.05 })); later(500, () => A.noise(0.7, { volume: 0.04, attack: 0.1, filter: { type: 'lowpass', freq: 240 } })); later(700, () => { bell(1760, 0.05, 0.3); later(120, () => bell(2093, 0.04, 0.3)); }); },
        rageCat() { A.tone(55, 1.1, { type: 'sawtooth', detune: 20, volume: 0.07, attack: 0.2, filter: { type: 'lowpass', freq: 260 } }); A.noise(1.1, { volume: 0.06, attack: 0.2, filter: { type: 'lowpass', freq: 220 } }); later(650, () => A.tone(330, 0.9, { type: 'sawtooth', slideTo: 220, attack: 0.12, volume: 0.06, filter: { type: 'bandpass', freq: 900, to: 600 } })); later(1250, () => bell(1760, 0.05, 0.4)); },
        icebird() { [0, 260].forEach(ms => later(ms, () => A.tone(1400, 0.5, { type: 'sawtooth', slideTo: 2300, detune: 30, attack: 0.04, volume: 0.05, filter: { type: 'bandpass', freq: 2200 } }))); whoosh(0.1, 300, 1400, 0.9); later(700, () => [2093, 2637, 3136].forEach((f, i) => later(i * 80, () => A.tone(f, 0.35, { type: 'sine', volume: 0.03 })))); },
    };
    // What each boss throws sounds like what it is.
    const THROWS = {
        snowballs() { whoosh(0.09, 250, 900, 0.45); kick(90, 0.12, 0.3); },
        snowball() { whoosh(0.035, 500, 1500, 0.22); },
        // The bird squad's murmuration: a soft rush of many wings and chirps; its V: a swoop
        // and a cry. The mech birds' lanes: tin wings rattling.
        cloud() { A.noise(1.2, { volume: 0.08, attack: 0.3, filter: { type: 'bandpass', freq: 1400, to: 2200 } }); for (let i = 0; i < 9; i++) later(i * 90 + Math.random() * 60, () => A.tone(2800 + Math.random() * 1200, 0.05, { type: 'sine', volume: 0.02 })); },
        lanes() { A.noise(0.9, { volume: 0.07, attack: 0.15, filter: { type: 'bandpass', freq: 2400, to: 1200 } }); for (let i = 0; i < 8; i++) later(i * 50, () => clack(0.025)); },
        vee() { whoosh(0.08, 600, 2400, 0.4); A.tone(1800, 0.18, { type: 'triangle', slideTo: 2600, volume: 0.04 }); },
        // A flock of sparrows: a burst of chirps; a mob of crows: harsh caws, one after
        // another; an owl coming out of the dark: a soft hoot, and nothing as it swoops.
        sparrows() { for (let i = 0; i < 8; i++) later(i * 55 + Math.random() * 30, () => A.tone(1500 + Math.random() * 900, 0.1, { type: 'sawtooth', slideTo: 2600, volume: 0.025, filter: { type: 'lowpass', freq: 3200 } })); },
        mob() { [0, 190, 380].forEach(ms => later(ms + Math.random() * 40, () => { A.tone(640 + Math.random() * 80, 0.17, { type: 'sawtooth', slideTo: 470, detune: 30, volume: 0.05, filter: { type: 'lowpass', freq: 1900 } }); A.noise(0.12, { volume: 0.03, filter: { type: 'bandpass', freq: 1400 } }); })); },
        owl() { [0, 420].forEach((ms, i) => later(ms, () => A.tone(i ? 340 : 380, i ? 0.5 : 0.28, { type: 'sine', slideTo: i ? 300 : 350, attack: 0.06, volume: 0.05 }))); },
        // The mech birds: a tin crow's clanking caw as it sets off; the owl's searchlight
        // humming on, a double beep as it locks, a falling screech as it dives.
        crow() { A.tone(720, 0.14, { type: 'square', slideTo: 520, volume: 0.025, filter: { type: 'lowpass', freq: 2200 } }); clack(0.03); },
        spot() { A.tone(180, 0.9, { type: 'sawtooth', slideTo: 240, attack: 0.2, volume: 0.025, filter: { type: 'lowpass', freq: 900 } }); },
        lock() { [0, 110].forEach(ms => later(ms, () => A.tone(1760, 0.07, { type: 'square', volume: 0.035 }))); },
        dive() { A.tone(2400, 0.6, { type: 'sawtooth', slideTo: 700, volume: 0.025, filter: { type: 'lowpass', freq: 3000 } }); whoosh(0.07, 400, 1800, 0.5); },
        // The Yule Cat's web of yarn: soft twangs as the strands pull taut.
        web() { [0, 90, 180].forEach((ms, i) => later(ms, () => A.tone(330 + i * 110, 0.25, { type: 'triangle', slideTo: 260 + i * 110, volume: 0.04 }))); },
        // The mech snowman's grid barrage: a cannon thump and a clank; its sweeping
        // column: a rising mechanical whirr.
        grid() { kick(70, 0.14, 0.25); A.tone(320, 0.14, { type: 'square', slideTo: 160, volume: 0.04 }); A.noise(0.18, { volume: 0.05, filter: { type: 'bandpass', freq: 900 } }); },
        sweep() { A.tone(170, 0.9, { type: 'sawtooth', slideTo: 340, volume: 0.04, filter: { type: 'lowpass', freq: 900 } }); whoosh(0.06, 300, 1500, 0.8); },
        row() { kick(78, 0.16); later(110, () => snare(0.07)); later(220, () => snare(0.05)); },
        aimed() { A.tone(540, 0.09, { type: 'triangle', slideTo: 260, volume: 0.07 }); clack(0.05); },
        blocks() { for (let i = 0; i < 6; i++) later(Math.random() * 240, () => clack(0.05)); },
        present() { A.tone(1250, 0.07, { type: 'square', slideTo: 480, volume: 0.035, filter: { type: 'lowpass', freq: 3000 } }); },
        coal() { A.noise(0.25, { volume: 0.022, filter: { type: 'highpass', freq: 2600 } }); whoosh(0.03, 200, 700, 0.25); },
        crows() { [0, 170].forEach(ms => later(ms, () => A.tone(640, 0.13, { type: 'sawtooth', slideTo: 470, volume: 0.04, filter: { type: 'lowpass', freq: 1600 } }))); },
        icicles() { for (let i = 0; i < 4; i++) later(i * 45, () => A.tone(2200 + Math.random() * 1600, 0.12, { type: 'sine', volume: 0.025 })); },
        wisps() { A.tone(900, 0.7, { type: 'sine', slideTo: 1500, detune: 25, attack: 0.25, volume: 0.04 }); },
        beam() { A.noise(0.5, { volume: 0.13, filter: { type: 'bandpass', freq: 1400, to: 400 } }); A.tone(220, 2, { type: 'sawtooth', slideTo: 165, detune: 15, attack: 0.05, volume: 0.05, filter: { type: 'lowpass', freq: 1300 } }); A.tone(1760, 2, { type: 'sine', detune: 30, volume: 0.015 }); },
        twister() { A.noise(1.4, { volume: 0.09, attack: 0.4, filter: { type: 'bandpass', freq: 300, to: 1100 } }); A.tone(140, 1.2, { type: 'sawtooth', slideTo: 210, detune: 25, attack: 0.3, volume: 0.025, filter: { type: 'lowpass', freq: 600 } }); },
        slash() { whoosh(0.06, 900, 3800, 0.16); A.tone(2400, 0.08, { type: 'sine', slideTo: 3600, volume: 0.02 }); },
        gingerlings() { [0, 90, 180, 270].forEach((ms, i) => later(ms, () => A.tone(1300 + i * 220, 0.09, { type: 'square', slideTo: 1900 + i * 220, volume: 0.03 }))); },
        // The gingerbread man's syrup: a squelchy squeeze and a glug; his cream: a soft hiss;
        // a cane: a light whirr.
        syrup() { A.tone(180, 0.35, { type: 'sine', slideTo: 90, volume: 0.08 }); A.noise(0.3, { volume: 0.05, attack: 0.05, filter: { type: 'lowpass', freq: 700, to: 250 } }); [0, 140, 280].forEach(ms => later(ms + 200, () => A.tone(260, 0.12, { type: 'sine', slideTo: 170, volume: 0.05 }))); },
        cream() { A.noise(0.35, { volume: 0.05, attack: 0.05, filter: { type: 'bandpass', freq: 900, to: 400 } }); A.tone(300, 0.25, { type: 'sine', slideTo: 200, volume: 0.05 }); },
        cane() { whoosh(0.05, 900, 2600, 0.3); A.tone(1500, 0.2, { type: 'triangle', slideTo: 1200, volume: 0.015 }); },
        feathers() { whoosh(0.07, 1200, 4200, 0.3); for (let i = 0; i < 3; i++) later(i * 40, () => A.tone(2600 + i * 400, 0.1, { type: 'sine', volume: 0.02 })); },
        // A frost-fire pinwheel: a roar of cold flame, each spoke whooshing round, a high
        // shimmer over it; a crystal curtain: a long glassy rustle of falling ice.
        pinwheel() { A.noise(2.6, { volume: 0.1, attack: 0.3, filter: { type: 'bandpass', freq: 600, to: 1800 } }); for (let i = 0; i < 8; i++) later(i * 320, () => whoosh(0.05, 500, 1600, 0.25)); A.tone(1320, 2.4, { type: 'sine', volume: 0.015, detune: 20 }); },
        curtain() { A.noise(2.2, { volume: 0.06, attack: 0.4, filter: { type: 'highpass', freq: 5200 } }); for (let i = 0; i < 10; i++) later(i * 170 + Math.random() * 80, () => A.tone(2800 + Math.random() * 2000, 0.12, { type: 'sine', volume: 0.018 })); },
        // Krampus: his chain rattling as it swings out; a cowbell's clang; the swish and
        // crack of his birch switch. The reborn phoenix's comets: a deep icy roar.
        chain() { for (let i = 0; i < 7; i++) later(i * 45, () => clack(0.045)); whoosh(0.07, 250, 900, 0.6); },
        bell() { bell(600 + Math.random() * 120, 0.06, 0.35); A.tone(300, 0.2, { type: 'square', slideTo: 260, volume: 0.02, filter: { type: 'lowpass', freq: 1200 } }); },
        birch() { whoosh(0.08, 1200, 4200, 0.22); later(160, () => A.noise(0.06, { volume: 0.12, filter: { type: 'highpass', freq: 2400 } })); },
        comets() { A.noise(0.9, { volume: 0.1, attack: 0.05, filter: { type: 'bandpass', freq: 900, to: 300 } }); for (let i = 0; i < 5; i++) later(i * 60, () => A.tone(2400 + Math.random() * 1400, 0.25, { type: 'sine', volume: 0.02 })); },
        // The mech soldiers: a gunner's pop as its jaw snaps; a musician's brassy blast; a
        // charger's clanking dash; the squad's popguns, a quick triple pop.
        gunner() { A.tone(620, 0.07, { type: 'sine', slideTo: 260, volume: 0.05 }); A.noise(0.05, { volume: 0.05, filter: { type: 'bandpass', freq: 1700 } }); clack(0.03); },
        horn() { [0, 400, 800].forEach(ms => later(ms, () => A.tone(233, 0.32, { type: 'sawtooth', slideTo: 247, detune: 12, attack: 0.03, volume: 0.04, filter: { type: 'lowpass', freq: 1600 } }))); },
        charge() { for (let i = 0; i < 6; i++) later(i * 70, () => clack(0.04)); whoosh(0.06, 300, 1100, 0.5); },
        // The squad's wall: a snare roll as the soldiers fly in to line up (its bugle call is
        // the charge warning); a rush as the row charges.
        wall() { for (let i = 0; i < 20; i++) later(200 + i * 60, () => snare(0.02 + i * 0.002)); },
        wallCharge() { A.noise(1.1, { volume: 0.12, attack: 0.08, filter: { type: 'bandpass', freq: 500, to: 1800 } }); kick(70, 0.12, 0.3); for (let i = 0; i < 6; i++) later(i * 70, () => clack(0.04)); },
        goldnuts() { [0, 40, 80].forEach(ms => later(ms, () => { A.tone(880, 0.06, { type: 'sine', slideTo: 420, volume: 0.05 }); A.noise(0.04, { volume: 0.05, filter: { type: 'bandpass', freq: 2200 } }); })); },
        // The Yule Cat: a hiss and a rush as it pounces; soft bounces of yarn; a pine's
        // creak and crash; a spire's stone cracking and its blocks tumbling; the rake of its
        // claws; a long angry hiss as it bristles, and a rattling spray as its needles fly.
        hiss() { A.noise(0.6, { volume: 0.1, attack: 0.05, filter: { type: 'highpass', freq: 2600 } }); A.tone(520, 0.5, { type: 'sawtooth', slideTo: 380, detune: 40, volume: 0.02, filter: { type: 'lowpass', freq: 1400 } }); },
        needles() { for (let i = 0; i < 6; i++) later(i * 25, () => A.noise(0.08, { volume: 0.05, filter: { type: 'bandpass', freq: 3600 + i * 300, to: 1800 } })); whoosh(0.06, 900, 3400, 0.3); },
        spire() { kick(55, 0.18, 0.4); A.noise(0.5, { volume: 0.14, filter: { type: 'lowpass', freq: 1800, to: 300 } }); for (let i = 0; i < 6; i++) later(120 + i * 60 + Math.random() * 30, () => clack(0.06)); },
        pounce() { A.noise(0.35, { volume: 0.09, filter: { type: 'highpass', freq: 3000 } }); later(200, () => whoosh(0.12, 300, 1200, 0.7)); },
        grab() { [0, 70].forEach(ms => later(ms, () => A.noise(0.12, { volume: 0.07, filter: { type: 'bandpass', freq: 2600, to: 1300 } }))); A.tone(420, 0.25, { type: 'sawtooth', slideTo: 300, volume: 0.03, filter: { type: 'lowpass', freq: 1200 } }); },
        yarn() { for (let i = 0; i < 4; i++) later(i * 90 + Math.random() * 40, () => A.tone(240 + Math.random() * 120, 0.14, { type: 'sine', slideTo: 420, volume: 0.05 })); },
        tree() { A.tone(140, 0.6, { type: 'sawtooth', slideTo: 90, volume: 0.035, filter: { type: 'lowpass', freq: 500 } }); later(500, () => { A.noise(0.6, { volume: 0.12, filter: { type: 'lowpass', freq: 1200, to: 200 } }); kick(60, 0.15, 0.4); }); },
        claw() { [0, 40, 80, 120].forEach(ms => later(ms, () => A.noise(0.1, { volume: 0.045, filter: { type: 'bandpass', freq: 3200, to: 1600 } }))); A.tone(1900, 0.12, { type: 'sawtooth', slideTo: 1100, volume: 0.015 }); },
        lunge() { A.noise(0.9, { volume: 0.16, attack: 0.05, filter: { type: 'bandpass', freq: 700, to: 200 } }); A.tone(90, 0.9, { type: 'sawtooth', slideTo: 55, detune: 30, volume: 0.09, filter: { type: 'lowpass', freq: 800, to: 300 } }); },
    };
    let whooshAt = 0;
    function play(name, e, run) {
        if (name === 'shoot') { whoosh(0.05, 1500, 4200, 0.13); A.tone(660, 0.08, { type: 'sine', slideTo: 990, volume: 0.04 }); }
        else if (name === 'deliver') { bell(1319, 0.08); later(80, () => bell(1760, 0.08)); jingle(0.03); }
        else if (name === 'perfect') later(150, () => arpeggio([2093, 2637, 3136], 55, 0.05, 'sine'));
        else if (name === 'rainbow') later(120, () => { arpeggio([2093, 2637, 3136, 4186, 5274], 45, 0.05, 'sine'); jingle(0.05); later(240, () => bell(2093, 0.06, 0.6)); });
        else if (name === 'heart') arpeggio([660, 880, 1320, 1760], 55, 0.07, 'sine');
        else if (name === 'heartIn') { whoosh(0.05, 2400, 900, 0.35); later(120, () => bell(1568, 0.05, 0.4)); }
        else if (name === 'heartLost') { arpeggio([880, 660, 494], 90, 0.06, 'sine'); whoosh(0.05, 1800, 600, 0.6); }
        else if (name === 'miss') A.tone(170, 0.12, { type: 'triangle', slideTo: 90, volume: 0.07 });
        else if (name === 'blocked') { A.noise(0.14, { volume: 0.12, filter: { type: 'lowpass', freq: 600 } }); A.tone(120, 0.12, { type: 'square', slideTo: 60, volume: 0.05, filter: { type: 'lowpass', freq: 500 } }); }
        else if (name === 'hit') { A.noise(0.42, { volume: 0.2, filter: { type: 'lowpass', freq: 2500, to: 150 } }); A.tone(110, 0.35, { type: 'sawtooth', slideTo: 40, volume: 0.12, filter: { type: 'lowpass', freq: 800 } }); later(40, () => A.tone(880, 0.12, { type: 'square', slideTo: 440, volume: 0.03 })); }
        else if (name === 'dead') A.tone(440, 1, { type: 'sawtooth', slideTo: 90, volume: 0.07, filter: { type: 'lowpass', freq: 1500, to: 300 } });
        // Into smoke: a soft, muffled rush.
        else if (name === 'smoke') A.noise(0.6, { volume: 0.07, attack: 0.1, filter: { type: 'lowpass', freq: 700, to: 250 } });
        else if (name === 'whoosh') {
            // Something just flew past close by; not straight after a knock, and not a flurry.
            if (run.time - whooshAt < 0.25 || run.invuln > 0) return;
            whooshAt = run.time; whoosh(0.07, 450 + Math.random() * 200, 2600, 0.24);
        }
        else if (name === 'stage') arpeggio([659, 659, 659], 150, 0.06, 'sine');
        else if (name === 'stomp') { kick(55, 0.07, 0.25); later(60, () => bell(1760, 0.015, 0.25)); }
        else if (name === 'boss') { (BOSS_CALLS[e.kind] || BOSS_CALLS.snowman)(); }
        else if (name === 'throw') { if (THROWS[e.what]) THROWS[e.what](); }
        else if (name === 'bossHit') {
            // Higher as the boss weakens.
            const f = 280 + 420 * (1 - e.hp / e.max);
            A.noise(0.06 + 0.03 * e.damage, { volume: 0.06 + 0.05 * e.damage, filter: { type: 'bandpass', freq: 1500 } }); A.tone(f, 0.13, { type: 'square', slideTo: f / 2, volume: 0.07 }); kick(125 - 15 * e.damage, 0.06 + 0.05 * e.damage, 0.12 + 0.05 * e.damage);
            if (e.perfect) bell(f * 4, 0.05, 0.3);
        }
        else if (name === 'bossDown') {
            A.noise(1.3, { volume: 0.24, filter: { type: 'lowpass', freq: 2200, to: 100 } }); kick(90, 0.28, 0.9);
            later(450, () => { arpeggio([523, 659, 784, 1046], 110, 0.1); arpeggio([262, 330, 392, 523], 110, 0.04, 'square'); });
            later(900, () => { [1046, 1319, 1568].forEach(f => A.tone(f, 0.7, { type: 'triangle', volume: 0.06 })); jingle(0.05); });
        }
        else if (name === 'aim') { for (let i = 0; i < 7; i++) later(i * 70, () => clack(0.05)); later(520, () => [0, 120].forEach(ms => later(ms, () => A.tone(1760, 0.08, { type: 'square', volume: 0.04 })))); }
        else if (name === 'charge') {
            // Each boss's own warning: the dragon rears up with a growl; the raging cat
            // yowls; the toy soldiers' bugle sounds the charge; the black sleigh sounds its klaxon.
            const kind = run.boss && run.boss.kind;
            if (kind === 'dragon') { A.tone(70, 1, { type: 'sawtooth', slideTo: 140, detune: 35, attack: 0.2, volume: 0.09, filter: { type: 'lowpass', freq: 500, to: 1400 } }); A.noise(1, { volume: 0.08, attack: 0.4, filter: { type: 'bandpass', freq: 400, to: 900 } }); }
            else if (kind === 'rageCat') { A.tone(420, 0.7, { type: 'sawtooth', slideTo: 760, detune: 25, attack: 0.08, volume: 0.05, filter: { type: 'lowpass', freq: 1800 } }); later(450, () => A.tone(760, 0.4, { type: 'sawtooth', slideTo: 380, detune: 25, volume: 0.045, filter: { type: 'lowpass', freq: 1800 } })); }
            else if (kind === 'mechSoldiers') [[392, 0], [523, 140], [659, 280], [784, 420], [659, 640], [784, 780]].forEach(([f, ms], i) => later(ms, () => brass([f], 0.045, i === 5 ? 0.6 : 0.13)));
            else { [880, 660, 880, 660].forEach((f, i) => later(i * 120, () => A.tone(f, 0.1, { type: 'square', volume: 0.05 }))); A.tone(60, 1, { type: 'sawtooth', slideTo: 180, volume: 0.08, filter: { type: 'lowpass', freq: 400, to: 1600 } }); }
        }
        // A boss going on to its next bar: a roar and a crack of ice; the phoenix reborn: a
        // burst of cold flame and its cry, rising.
        else if (name === 'bossBar' && e.kind === 'icebird') {
            A.noise(1.4, { volume: 0.06, attack: 0.5, filter: { type: 'highpass', freq: 3500 } }); A.tone(660, 1.2, { type: 'sine', slideTo: 1320, attack: 0.4, volume: 0.03 });
            later(250, () => BOSS_CALLS.icebird()); later(700, () => arpeggio([1046, 1319, 1568, 2093, 2637], 70, 0.06, 'sine'));
        }
        // The dragon on its second bar: a deep swell, then a roar that rises (a knock falls),
        // and ice ringing.
        else if (name === 'bossBar') {
            A.tone(48, 1.6, { type: 'sine', slideTo: 62, attack: 0.6, volume: 0.09 });
            later(400, () => { A.tone(70, 1.1, { type: 'sawtooth', slideTo: 118, detune: 25, attack: 0.35, volume: 0.07, filter: { type: 'lowpass', freq: 700, to: 1500 } }); A.noise(1.1, { volume: 0.05, attack: 0.45, filter: { type: 'bandpass', freq: 800, to: 1600 } }); });
            later(1000, () => [2637, 3136, 3951].forEach((f, i) => later(i * 90, () => A.tone(f, 0.4, { type: 'sine', volume: 0.02 }))));
        }
        else if (name === 'beam') {
            const aim = beamAim;
            A.tone(200, aim, { type: 'sine', slideTo: 900, attack: aim * 0.85, volume: 0.07 }); A.tone(400, aim, { type: 'triangle', slideTo: 1800, attack: aim * 0.85, volume: 0.03 });
            for (let i = 0; i < 6; i++) later(aim * 1000 * (1 - 0.5 / (i + 1)), () => A.tone(1400 + i * 180, 0.06, { type: 'sine', volume: 0.03 }));
        }
        else if (name === 'volley') [0, 90, 180, 270].forEach(ms => later(ms, () => A.tone(1500, 0.04, { type: 'square', volume: 0.045 })));
        else if (name === 'learn') arpeggio([784, 1175], 90, 0.05, 'sine');
    }
    // While a boss fights, a low drum keeps time, quickening as it weakens.
    let beatIn = 0, beat = 0;
    function drum(run, dt) {
        const b = run.boss;
        if (!b || run.over) { beatIn = 0; return; }
        if ((beatIn -= dt) > 0) return;
        beatIn = 60 / (108 + 52 * (1 - b.hp / b.max));
        if (beat++ % 2) A.noise(0.03, { volume: 0.015, filter: { type: 'highpass', freq: 7000 } });
        else kick(62, 0.07, 0.22);
    }
    return { play: play, drum: drum };
};
