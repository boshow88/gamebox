/*
 * The recap's background tune: sixteen bars, synthesised, no sound file. Bars are written a
 * second ahead while it plays; rendering the whole loop first would freeze a phone.
 * Melody notation: note/length in sixteenths, '-' is a rest, sixteen to a bar.
 */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GameBoxRecapMusic = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';
    var BPM = 104, STEP = 15 / BPM, BAR = STEP * 16, SWING = 0.6, LEVEL = 0.84, VOLUME = 0.8;
    var SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    // MIDI notes; the first is the bass.
    var CHORDS = { C: [48, 52, 55], F: [41, 45, 48], Am: [45, 48, 52], Dm: [38, 41, 45], E7: [40, 44, 47], B7: [47, 51, 54], Bdim: [47, 50, 53] };
    // A tiptoeing marimba, then the same trouble told by a reed.
    var BARS = [
        ['Am', 'A4/2 -/2 C5/2 -/2 E5/2 D#5/2 E5/2 -/2'], ['Am', 'C5/2 -/2 A4/2 -/2 G#4/2 A4/2 -/4'],
        ['Dm', 'D5/2 -/2 F5/2 -/2 A5/2 G#5/2 A5/2 -/2'], ['E7', 'G#5/2 -/2 E5/2 -/2 D5/2 B4/2 G#4/2 -/2'],
        ['Am', 'A4/2 -/2 C5/2 -/2 E5/2 D#5/2 E5/2 -/2'], ['Am', 'C5/2 -/2 E5/2 -/2 A5/2 -/2 E5/2 -/2'],
        ['Bdim E7', 'F5/2 E5/2 D5/2 C5/2 B4/2 G#4/2 B4/2 D5/2'], ['Am', 'C5/2 -/2 B4/2 -/2 A4/2 -/6'],
        ['F', 'A5/4 F5/2 A5/2 C6/4 A5/4'], ['C', 'G5/4 E5/2 G5/2 C6/4 G5/4'],
        ['F', 'A5/4 F5/2 A5/2 C6/2 D6/2 C6/2 A5/2'], ['C', 'G5/6 E5/2 G5/4 -/4'],
        ['Dm', 'F5/4 D5/2 F5/2 A5/4 F5/4'], ['Am', 'E5/4 C5/2 E5/2 A5/4 E5/4'],
        ['B7', 'D#5/2 F#5/2 A5/2 F#5/2 D#5/2 F#5/2 B5/4'], ['E7', 'G#5/2 -/2 B5/2 -/2 E5/2 -/6']
    ];

    function midi(name) { var m = /^([A-G])(#?)(\d)$/.exec(name); return 12 * (+m[3] + 1) + SEMITONES[m[1]] + (m[2] ? 1 : 0); }
    function hz(note) { return 440 * Math.pow(2, (note - 69) / 12); }

    function instruments(ac, out, echo) {
        var noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), data = noise.getChannelData(0);
        for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        function envelope(t, peak, attack, hold, release) {
            var g = ac.createGain(), off = t + Math.max(attack, hold);
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setValueAtTime(peak, off);
            g.gain.exponentialRampToValueAtTime(0.0004, off + release); g.gain.linearRampToValueAtTime(0, off + release + 0.01);
            g.connect(out); return g;
        }
        function tone(type, pitch, t, length, to, cents) {
            var o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(pitch, t); if (cents) o.detune.value = cents;
            o.connect(to); o.start(t); o.stop(t + length); return o;
        }
        function filter(type, frequency, q, to) { var f = ac.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f; }
        function hiss(t, length, type, frequency, q, peak) {
            var s = ac.createBufferSource(); s.buffer = noise;
            s.connect(filter(type, frequency, q, envelope(t, peak, 0.001, 0.002, length))); s.start(t, Math.random() * 0.5); s.stop(t + length + 0.05);
        }
        return {
            marimba: function (note, t, v) {
                var g = envelope(t, v, 0.002, 0.004, 0.32);
                tone('sine', hz(note), t, 0.4, g); tone('sine', hz(note) * 4, t, 0.1, envelope(t, v * 0.35, 0.001, 0.002, 0.06)); g.connect(echo);
            },
            reed: function (note, t, length, v) {
                var g = envelope(t, v, 0.025, length * 0.8, 0.08), f = filter('lowpass', 1700, 0.8, g);
                tone('square', hz(note), t, length + 0.15, f); tone('triangle', hz(note), t, length + 0.15, f, 4); g.connect(echo);
            },
            bass: function (note, t, v) { var g = envelope(t, v, 0.005, 0.05, 0.3); tone('triangle', hz(note), t, 0.45, g); tone('sine', hz(note), t, 0.45, g); },
            kick: function (t, v) { tone('sine', 150, t, 0.28, envelope(t, v, 0.002, 0.03, 0.2)).frequency.exponentialRampToValueAtTime(46, t + 0.11); },
            snap: function (t) { hiss(t, 0.05, 'bandpass', 2700, 4, 0.32); },
            hat: function (t) { hiss(t, 0.035, 'highpass', 7600, 0.7, 0.045); }
        };
    }
    function writeBar(play, index, from) {
        var chords = BARS[index][0].split(' '), second = index >= 8, step = 0;
        function at(x) { return from + (x + (x % 4 === 2 ? SWING : 0)) * STEP; }
        BARS[index][1].split(' ').forEach(function (token) {
            var part = token.split('/'), length = +part[1], note = part[0] === '-' ? null : midi(part[0]);
            if (note !== null && second) play.reed(note, at(step), length * STEP * 0.9, 0.13);
            else if (note !== null) { play.marimba(note, at(step), 0.42); play.marimba(note - 12, at(step), 0.16); }
            step += length;
        });
        for (var x = 0; x < 16; x += 2) {
            var chord = CHORDS[chords[chords.length > 1 && x >= 8 ? 1 : 0]], t = at(x), bass = chord[0];
            if (x === 0) play.bass(bass, t, 0.4);
            if (x === 8) play.bass(bass + 7 - (bass > 41 ? 12 : 0), t, 0.4);
            if (second && x === 14) play.bass(bass + 4, t, 0.22);
            if (x === 4 || x === 12) { chord.forEach(function (note) { play.marimba(note + 12, t, 0.13); }); play.snap(t); }
            if (x % 4 === 2) play.hat(t);
            if (second && x % 4 === 0) play.kick(t, x ? 0.12 : 0.25);
        }
    }

    var context = null, playing = null;
    // shared: a sound the page around this one already unlocked with a tap (overlay.js).
    function start(shared) {
        var Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        try { context = context || shared || new Context(); } catch (e) { return; }
        // Only a tap may wake it; a swipe can't on an iPhone, so every tap asks again.
        if (context.state !== 'running') Promise.resolve(context.resume()).catch(function () {});
        if (playing) return;
        var out = context.createGain(), limit = context.createWaveShaper(), fade = context.createGain(), curve = new Float32Array(2049);
        var send = context.createGain(), echo = context.createDelay(1), back = context.createGain();
        for (var i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * 3.45) / 1.15;      // rounds off the peaks
        limit.curve = curve; out.gain.value = LEVEL / 3; fade.gain.value = VOLUME;
        out.connect(limit); limit.connect(fade); fade.connect(context.destination);
        send.gain.value = 0.14; back.gain.value = 0.25; echo.delayTime.value = STEP * 3;
        send.connect(echo); echo.connect(back); back.connect(echo); echo.connect(out);
        var me = playing = { fade: fade, next: context.currentTime + 0.08, bar: 0, timer: null }, play = instruments(context, out, send);
        (function ahead() {
            while (me.next < context.currentTime + 1.2) { writeBar(play, me.bar, me.next); me.bar = (me.bar + 1) % BARS.length; me.next += BAR; }
            me.timer = setTimeout(ahead, 250);
        })();
    }
    function stop() {
        if (!playing) return;
        var me = playing, t = context.currentTime; playing = null; clearTimeout(me.timer);
        me.fade.gain.setValueAtTime(VOLUME, t); me.fade.gain.linearRampToValueAtTime(0, t + 0.15);
        setTimeout(function () { me.fade.disconnect(); }, 300);
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () {
        if (!context) return;
        Promise.resolve(document.hidden ? context.suspend() : context.resume()).catch(function () {});
    });
    return { BARS: BARS, CHORDS: CHORDS, midi: midi, start: start, stop: stop, isPlaying: function () { return !!playing; } };
});
