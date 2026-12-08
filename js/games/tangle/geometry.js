/** Canonical rigid quarter-circle geometry, kinematics and capsule collision tests. */
(function (global) {
    'use strict';
    const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
    const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
    const mul = (a, s) => [a[0]*s, a[1]*s, a[2]*s];
    const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const length = a => Math.hypot(...a);
    const unit = a => mul(a, 1 / (length(a) || 1));
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
    const finite = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
    function rotate(v, axis, angle) {
        const c = Math.cos(angle), s = Math.sin(angle);
        return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v)*(1-c)));
    }
    const localPoint = (t, radius = 1) => [radius*Math.sin(t), radius*(1-Math.cos(t)), 0];
    const worldPoint = (body, local) => add(body.p, add(add(mul(body.u, local[0]), mul(body.v, local[1])), mul(body.w, local[2])));
    const toLocal = (body, point) => { const d = sub(point, body.p); return [dot(d, body.u), dot(d, body.v), dot(d, body.w)]; };

    function forward(state, config) {
        let p = state.p.slice(), u = state.u.slice(), v = state.v.slice();
        const bodies = [];
        for (let i = 0; i < config.count; i++) {
            const w = unit(cross(u, v)), end = add(p, mul(add(u, v), config.radius));
            bodies.push({ p, u, v, w, end });
            if (i < state.angles.length) {
                const a = state.angles[i];
                p = end; v = unit(add(mul(u, -Math.cos(a)), mul(w, Math.sin(a))));
                u = bodies[i].v;
            }
        }
        return bodies;
    }

    function segmentDistance2(p, q, a, b, witness) {
        const d1 = sub(q, p), d2 = sub(b, a), r = sub(p, a);
        const aa = dot(d1, d1), ee = dot(d2, d2), f = dot(d2, r);
        let s = 0, t = 0;
        if (aa < 1e-20 && ee < 1e-20) { if(witness)Object.assign(witness,{a:p.slice(),b:a.slice()});return dot(r, r); }
        if (aa < 1e-20) t = clamp(f/ee, 0, 1);
        else {
            const c = dot(d1, r);
            if (ee < 1e-20) s = clamp(-c/aa, 0, 1);
            else {
                const bb = dot(d1, d2), denom = aa*ee-bb*bb;
                if (denom > 1e-20) s = clamp((bb*f-c*ee)/denom, 0, 1);
                t = (bb*s+f)/ee;
                if (t < 0) { t = 0; s = clamp(-c/aa, 0, 1); }
                else if (t > 1) { t = 1; s = clamp((bb-c)/aa, 0, 1); }
            }
        }
        const d = sub(add(p, mul(d1, s)), add(a, mul(d2, t)));
        if(witness)Object.assign(witness,{a:add(p,mul(d1,s)),b:add(a,mul(d2,t))});
        return dot(d, d);
    }

    // Same conservative capsules as the acceptance test; no collider shrinkage.
    function contacts(bodies, config, margin = .08*config.radius) {
        const shapes=capsules(bodies,config),result=[];
        for(let i=0;i<shapes.length;i++)for(let j=i+2;j<shapes.length;j++){
            if(config.topology==='closed'&&i===0&&j===shapes.length-1)continue;
            const a=shapes[i],b=shapes[j];
            if([0,1,2].some(k=>a.lo[k]>b.hi[k]+margin||b.lo[k]>a.hi[k]+margin))continue;
            for(let x=0;x<SLICES;x++)for(let y=0;y<SLICES;y++){
                const witness={},distance=Math.sqrt(segmentDistance2(a.points[x],a.points[x+1],b.points[y],b.points[y+1],witness));
                const gap=distance-a.r-b.r;
                if(gap>margin||distance<1e-12*config.radius)continue;
                result.push({i,j,x,y,a:witness.a,b:witness.b,normal:mul(sub(witness.a,witness.b),1/distance),gap});
            }
        }
        return result;
    }

    // Inflating by the chord sagitta encloses the analytic tube, including between samples.
    const SLICES = 8;
    function capsules(bodies, config) {
        const r = config.tube + config.radius*(1-Math.cos(Math.PI/(4*SLICES)));
        return bodies.map(body => {
            const points = Array.from({length:SLICES+1}, (_, i) => worldPoint(body, localPoint(i*Math.PI/(2*SLICES), config.radius)));
            const lo = [0,1,2].map(k => Math.min(...points.map(p => p[k]))-r);
            const hi = [0,1,2].map(k => Math.max(...points.map(p => p[k]))+r);
            return { points, lo, hi, r };
        });
    }

    function collision(bodies, config, stopAtFirst = false) {
        const shapes = capsules(bodies, config);
        let penetration = 0, pairs = 0, checks = 0;
        // Sweep-and-prune on X, then AABB overlap on the other axes.
        const order = shapes.map((_, i) => i).sort((a,b) => shapes[a].lo[0]-shapes[b].lo[0]);
        for (let ai = 0; ai < order.length; ai++) for (let bi = ai+1; bi < order.length; bi++) {
            const i = order[ai], j = order[bi], a = shapes[i], b = shapes[j];
            if (b.lo[0] > a.hi[0]) break;
            if (a.lo[1] > b.hi[1] || b.lo[1] > a.hi[1] || a.lo[2] > b.hi[2] || b.lo[2] > a.hi[2]) continue;
            // For tube < radius, adjacent tangent quarter-tubes lie on opposite sides
            // of their connector plane for ANY axial twist: axial coordinates are
            // -(radius + tube*cos(phi))*sin(s) and +(radius + tube*cos(phi))*sin(t).
            // Only the shared end disk meets. Capsule endcaps overlap artificially;
            // exempt only immediate neighbours, never second neighbours. See thickness-check.
            if (Math.abs(i-j) === 1 || (config.topology === 'closed' && Math.abs(i-j) === config.count-1)) continue;
            let depth = 0;
            for (let x = 0; x < SLICES; x++) for (let y = 0; y < SLICES; y++) {
                checks++;
                const d2 = segmentDistance2(a.points[x], a.points[x+1], b.points[y], b.points[y+1]);
                if (d2 < (a.r+b.r)**2) depth = Math.max(depth, a.r+b.r-Math.sqrt(d2));
            }
            if (depth > 0) { pairs++; penetration = Math.max(penetration, depth); if (stopAtFirst) return {penetration, pairs, checks}; }
        }
        return {penetration, pairs, checks};
    }

    function metrics(bodies, config) {
        let positionError = 0, axisError = 0, rigidityError = 0;
        for (let i = 0; i < bodies.length; i++) {
            const a = bodies[i], b = bodies[(i+1)%bodies.length];
            if (i+1 < bodies.length || config.topology === 'closed') {
                positionError = Math.max(positionError, length(sub(a.end,b.p)));
                axisError = Math.max(axisError, length(sub(a.v,b.u)));
            }
            rigidityError = Math.max(rigidityError, Math.abs(length(a.u)-1), Math.abs(length(a.v)-1), Math.abs(dot(a.u,a.v)));
        }
        return {positionError, axisError, rigidityError,
            closureError: config.topology === 'closed' ? length(sub(bodies.at(-1).end,bodies[0].p)) : 0,
            ...collision(bodies, config)};
    }

    global.TangleGeometry = {add, sub, mul, dot, cross, length, unit, clamp, finite, rotate,
        localPoint, worldPoint, toLocal, forward, segmentDistance2, capsules, collision, contacts, metrics, SLICES};
})(typeof window === 'undefined' ? globalThis : window);
