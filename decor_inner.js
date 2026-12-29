import * as THREE from 'three';
import { mkRnd, canvas, toTex, grime, signMaterial, decalMaterial, glowMaterial } from './gfx.js';

// Зоны 4–5 и платформа «Солнечной»: коллектор труб, пандус, шлюз, генератор, мраморная станция.
export function buildInner(scene, ctx) {
    const { F, C, S, EDGE, ZONES, steelMat, pipeMat, concreteMat, floorMat, lights, decorRoot: root } = ctx;
    const rnd = mkRnd(58);
    const anim = [];
    const add = (m, p = root) => { p.add(m); return m; };
    const box = (w, h, d, mat, x, y, z, p) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        return add(m, p);
    };
    const tube = (r, len, mat, x, y, z, axis = 'x', p) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
        if (axis === 'x') m.rotation.z = Math.PI / 2;
        if (axis === 'z') m.rotation.x = Math.PI / 2;
        m.position.set(x, y, z);
        m.castShadow = true;
        return add(m, p);
    };
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c2022, roughness: 0.75, metalness: 0.45 });
    const cable = new THREE.MeshStandardMaterial({ color: 0x0d0e0f, roughness: 0.6, metalness: 0.1 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 });
    const wetConcrete = concreteMat.clone();
    wetConcrete.color.set(0x56605c);
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x050c0f, roughness: 0.03, metalness: 0.45, transparent: true, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const glowMat = glowMaterial();

    function stencil(x, y, z, text, w = 0.7, bg = '#c9a71b', fg = '#1b1a12', seed = 1) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.2), signMaterial([text], { w: 256, h: 64, bg, fg, seed }));
        m.position.set(x, y, z);
        return add(m);
    }

    // ================= ЗОНА 4: коллектор труб (x 60…96, пол C) =================
    const X0 = 60, X1 = 96;
    box(X1 - X0, 9, 0.3, wetConcrete, (X0 + X1) / 2, C + 4.5, -3.15);                         // задняя стена
    box(X1 - X0 + 0.5, 0.9, 4.6, new THREE.MeshStandardMaterial({ color: 0x242a28, roughness: 1, map: concreteMat.map }), (X0 + X1) / 2, C + 3.95, -0.8); // низкая плита потолка
    for (let x = X0 + 2; x < X1; x += 5) box(0.45, 0.4, 4.5, concreteMat, x, C + 3.35, -0.8);   // рёбра
    // потёки по стене и грязные разводы по полу
    for (let i = 0; i < 16; i++) {
        const w = 0.5 + rnd() * 1.4;
        const d = new THREE.Mesh(new THREE.PlaneGeometry(w, 2 + rnd() * 3), decalMaterial((g, W, H) => {
            const gr = g.createLinearGradient(0, 0, 0, H);
            gr.addColorStop(0, 'rgba(20,25,22,0.0)'); gr.addColorStop(0.2, 'rgba(15,20,18,0.5)'); gr.addColorStop(1, 'rgba(15,20,18,0.0)');
            g.fillStyle = gr; g.fillRect(W * 0.3, 0, W * 0.4, H);
        }, 64, 256));
        d.position.set(X0 + 1 + rnd() * 34, C + 2.5 + rnd() * 1.2, -2.99);
        add(d);
    }
    for (let i = 0; i < 12; i++) {
        const p = new THREE.Mesh(new THREE.CircleGeometry(0.4 + rnd() * 0.9, 24), puddleMat);
        p.rotation.x = -Math.PI / 2; p.scale.set(1.6, 1, 0.5);
        const x = X0 + 2 + rnd() * 33;
        if (x > ZONES.corridor.sagL - 1 && x < ZONES.corridor.sagR + 1) continue;
        p.position.set(x, C + 0.014, -2 + rnd() * 2.5); add(p);
    }

    // плотный лабиринт труб: слева чёрные кабели, справа вертикальные стояки с фланцами
    const flange = (x, y, z, r, axis) => tube(r * 1.28, 0.14, pipeMat, x, y, z, axis);
    function run(x1, x2, y, z, r, flanges = true) {
        tube(r, x2 - x1, pipeMat, (x1 + x2) / 2, y, z, 'x');
        if (flanges) for (let x = x1 + 1.2 + rnd() * 2; x < x2 - 0.5; x += 2.6 + rnd() * 2) flange(x, y, z, r, 'x');
    }
    [[C + 0.55, -2.9, 0.17], [C + 1.05, -2.7, 0.11], [C + 2.4, -2.85, 0.3], [C + 2.95, -2.55, 0.2], [C + 3.2, -2.3, 0.1]].forEach(([y, z, r]) => run(X0, X1, y, z, r));
    // кабельные трассы на левой половине
    [C + 1.7, C + 2.0].forEach((y, i) => {
        box(20, 0.05, 0.5, dark, 70, y, -2.8 + i * 0.1);
        for (let k = 0; k < 7; k++) tube(0.03 + rnd() * 0.02, 20, cable, 70, y + 0.05 + (k % 2) * 0.04, -2.95 + k * 0.07 + i * 0.1, 'x');
        for (let x = 60.5; x < 80; x += 1.6) box(0.05, 0.4, 0.5, dark, x, y - 0.1, -2.82 + i * 0.1);
    });
    // стояки правой половины
    for (let x = 80.5; x < 95.5; x += 2.3 + rnd() * 1.2) {
        const r = 0.09 + rnd() * 0.12;
        tube(r, 5.2, pipeMat, x, C + 2.2, -2.45 - rnd() * 0.4, 'y');
        for (let y = C + 0.8; y < C + 3.6; y += 1.3) flange(x, y, -2.45, r, 'y');
        if (rnd() > 0.5) { // вентиль с красным маховиком
            const w = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 16), new THREE.MeshStandardMaterial({ color: 0x8a2b22, roughness: 0.5, metalness: 0.6 }));
            w.rotation.x = Math.PI / 2; w.position.set(x + 0.2, C + 1.5, -2.2); add(w);
        }
    }
    stencil(66, C + 2.55, -2.52, 'ПАР · 6 АТМ', 0.8);
    stencil(75, C + 2.5, -2.58, 'ГВС', 0.4, '#7a2a22', '#e8e0cc', 2);
    stencil(88, C + 3.1, -2.28, 'ХВС', 0.4, '#1f3d57', '#e8e0cc', 3);
    stencil(92, C + 1.8, -2.4, 'ДРЕНАЖ → ПЕРЕГОН', 1.1, '#c9a71b', '#1b1a12', 4);

    // низкая связка труб на головой (x 77.5…85): проход только пригнувшись, прижавшись к трубам
    {
        const bz = [-0.7, -0.1, 0.5, 0.95];
        bz.forEach((z, i) => run(ZONES.corridor.pipeL - 0.8, ZONES.corridor.pipeR + 0.8, C + 1.12 + 0.2 + i * 0.03, z, 0.2 - i * 0.02, false));
        for (let x = ZONES.corridor.pipeL; x < ZONES.corridor.pipeR; x += 1.8) box(0.08, 0.2, 2.2, dark, x, C + 1.55, 0.1);
        for (let k = 0; k < 4; k++) { const s = tube(0.012, 0.5, cable, 78.5 + k * 1.6, C + 0.9, 0.3, 'y'); s.rotation.z = (rnd() - 0.5) * 0.4; }
    }
    // просевший участок над дренажным каналом: треснувшие плиты, вода, торчащие прутья
    {
        const K = ZONES.corridor;
        const w = new THREE.Mesh(new THREE.PlaneGeometry(K.sagR - K.sagL, 4), puddleMat);
        w.rotation.x = -Math.PI / 2; w.position.set((K.sagL + K.sagR) / 2, C - K.sagDepth + 0.25, -0.9); add(w);
        for (let i = 0; i < 6; i++) { const s = box(0.9 + rnd() * 0.8, 0.12, 1.0 + rnd(), floorMat, K.sagL + 0.8 + i * 1.0, C - 0.05 - rnd() * 0.35, -1.2 + rnd() * 1.6); s.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5); }
        for (let i = 0; i < 7; i++) { const rb = tube(0.012, 0.8 + rnd() * 0.6, dark, K.sagL + rnd() * 6, C - 0.1, -1 + rnd() * 1.8, 'y'); rb.rotation.set((rnd() - 0.5), 0, (rnd() - 0.5)); }
    }
    // верстак + лампа: здесь собирается отмычка
    {
        const bx = 68.0;
        const wb = new THREE.MeshStandardMaterial({ color: 0x4d3b2a, roughness: 0.9 });
        box(2.4, 0.1, 0.9, wb, bx, C + 0.95, -1.8);
        [-1.05, 1.05].forEach((dx) => [-0.35, 0.35].forEach((dz) => box(0.09, 0.9, 0.09, dark, bx + dx, C + 0.45, -1.8 + dz)));
        box(2.2, 0.08, 0.7, dark, bx, C + 0.4, -1.8);
        const vise = box(0.3, 0.28, 0.25, new THREE.MeshStandardMaterial({ color: 0x353a3d, roughness: 0.5, metalness: 0.8 }), bx - 0.7, C + 1.13, -1.8);
        box(0.12, 0.04, 0.4, dark, bx - 0.7, C + 1.22, -1.55);
        // инструменты, банка, кружка
        for (let k = 0; k < 4; k++) box(0.04, 0.4, 0.02, dark, bx + 0.2 + k * 0.12, C + 1.25, -2.0).rotation.z = (k - 1.5) * 0.12;
        tube(0.08, 0.2, new THREE.MeshStandardMaterial({ color: 0x6a7a5a, roughness: 0.4, metalness: 0.5 }), bx + 0.8, C + 1.1, -1.7, 'y');
        tube(0.05, 0.1, new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.3, metalness: 0.7 }), bx + 0.5, C + 1.05, -1.5, 'y');
        // перфорированная доска с инструментом на стене и лампа
        box(1.8, 1.0, 0.04, new THREE.MeshStandardMaterial({ color: 0x3a3228, roughness: 1 }), bx, C + 2.0, -2.97);
        for (let k = 0; k < 9; k++) tube(0.012, 0.5 + rnd() * 0.3, dark, bx - 0.75 + k * 0.19, C + 2.0, -2.93, 'y');
        const lamp = lights.fixture(bx + 0.2, C + 2.9, -1.6, 0xffc680, true, 0.12, [3.6, 2.6]);
        const lb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), lamp); lb.position.set(bx + 0.2, C + 2.9, -1.6); add(lb);
        tube(0.012, 0.9, dark, bx + 0.2, C + 3.4, -1.6, 'y');
        const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), decalMaterial((g, w, h) => { g.fillStyle = '#c9c1a4'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4a44'; g.beginPath(); g.arc(w / 2, h * 0.38, 18, 0, 6.28); g.fill(); g.fillRect(w / 2 - 22, h * 0.5, 44, h * 0.4); grime(g, w, h, mkRnd(3), 40); }, 96, 128));
        photo.position.set(bx - 0.9, C + 2.5, -2.94); add(photo);
        stencil(bx, C + 3.0, -2.93, 'МАСТЕРСКАЯ ПЕРЕГОНА', 1.6, '#17372f', '#efece0', 6);
    }

    // остальной свет коллектора
    [64, 74, 82, 91].forEach((x, i) => {
        const on = i !== 2;
        const f = lights.fixture(x, C + 3.2, -2.4, 0xcfe0c8, on, 0.5, [2.6, 1.8]);
        box(1.0, 0.1, 0.12, dark, x, C + 3.3, -2.4);
        box(0.8, 0.05, 0.05, f, x, C + 3.24, -2.36);
    });

    // выход из вентиляции: открытая решётка
    {
        const g = new THREE.Group();
        for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.03), dark); b.position.x = -0.35 + i * 0.14; g.add(b); }
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.04), dark); fr.position.y = 0.4; g.add(fr);
        g.position.set(60.6, C + 0.45, 0.9); g.rotation.set(0.2, 1.1, -0.2);
        add(g);
    }

    // ================= дверь на выходе из коллектора: надписи =================
    {
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), signMaterial(['ВЫХОД В ПЕРЕГОН', 'ЗАМОК №7 · КЛЮЧ У ДЕЖУРНОГО'], { w: 1024, h: 256, bg: '#6b1b17', seed: 41 }));
        sg.position.set(94.2, C + 2.6, -2.9); add(sg);
        const hz = (z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), decalMaterial((g, w, h) => {
                for (let y = -h; y < h * 2; y += 56) { g.fillStyle = '#b89b17'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y - 28); g.lineTo(w, y + 4); g.lineTo(0, y + 32); g.fill(); }
                g.fillStyle = 'rgba(15,15,10,0.65)'; g.fillRect(0, 0, w, h);
                g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#b89b17'; g.fillRect(0, 0, w, h);
            }, 64, 256));
            m.position.set(96.0, C + 1.6, z); add(m);
        };
        hz(1.15);
    }

    // ================= ЗОНА 5: наклонный пандус к «Солнечной» =================
    {
        const R5 = ZONES.ramp;
        const rampEnd = R5.x0 + R5.n * R5.stepW;
        const sh = new THREE.Shape();
        sh.moveTo(R5.x0, C - 1); sh.lineTo(rampEnd, S - 1); sh.lineTo(rampEnd, S); sh.lineTo(R5.x0, C); sh.lineTo(R5.x0, C - 1);
        // клин пандуса: верхняя грань — линия от (x0, C) до (rampEnd, S)
        const w = new THREE.Shape();
        w.moveTo(R5.x0, C - 4); w.lineTo(rampEnd, S - 4); w.lineTo(rampEnd, S); w.lineTo(R5.x0, C); w.lineTo(R5.x0, C - 4);
        const geo = new THREE.ExtrudeGeometry(w, { depth: 4.2, bevelEnabled: false });
        const p = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5, p.getY(i) * 0.5);
        const ramp = new THREE.Mesh(geo, floorMat);
        ramp.position.z = -3.0; ramp.receiveShadow = true; ramp.castShadow = true;
        add(ramp);
        const slope = Math.atan2(S - C, rampEnd - R5.x0);
        // стена и перекрытие над пандусом
        const wallShape = new THREE.Shape();
        wallShape.moveTo(R5.x0 - 4, C - 1); wallShape.lineTo(116, C - 1); wallShape.lineTo(116, S + 5.5); wallShape.lineTo(R5.x0 - 4, C + 4.2); wallShape.lineTo(R5.x0 - 4, C - 1);
        const wg = new THREE.ShapeGeometry(wallShape);
        const wp = wg.attributes.position, wu = wg.attributes.uv;
        for (let i = 0; i < wp.count; i++) wu.setXY(i, wp.getX(i) * 0.3, wp.getY(i) * 0.3);
        const wall = new THREE.Mesh(wg, wetConcrete);
        wall.position.z = -3.0; add(wall);
        // трубы идут вдоль пандуса вверх
        [[1.5, 0.14], [2.1, 0.09], [2.9, 0.2]].forEach(([off, r], i) => {
            const L = (rampEnd - R5.x0 + 4) / Math.cos(slope);
            const t = tube(r, L, pipeMat, (R5.x0 + rampEnd) / 2 - 1, (C + S) / 2 + off, -2.85 + i * 0.15, 'x');
            t.rotation.z = Math.PI / 2 + slope;
        });
        // противоскользящие рейки и аварийные лампы
        for (let i = 0; i < R5.n; i += 2) {
            const x = R5.x0 + (i + 0.5) * R5.stepW, y = C + ((S - C) / R5.n) * (i + 0.5);
            const r = box(0.06, 0.03, 4.2, wood, x, y + 0.02, -0.9); r.rotation.z = slope * 0.0;
        }
        [102, 108].forEach((x, i) => {
            const y = C + ((S - C) / (rampEnd - R5.x0)) * (x - R5.x0) + 2.5;
            const f = lights.fixture(x, y, -2.5, 0xffb56a, i === 1, 0.6, [2.6, 1.9]);
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), f); b.position.set(x, y, -2.5); add(b);
            for (let k = 0; k < 4; k++) tube(0.008, 0.3, dark, x + (k - 1.5) * 0.06, y, -2.5, 'y');
        });
        // аварийный генератор: потрескивание и тёплый отсвет
        const gx = 113.4;
        const gm = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.6, metalness: 0.5, map: steelMat.map });
        box(2.6, 1.3, 1.1, gm, gx, S + 0.65, -2.2);
        box(0.8, 0.9, 0.6, dark, gx + 0.8, S + 1.75, -2.3);
        tube(0.1, 3.0, pipeMat, gx - 1.0, S + 2.6, -2.2, 'y');
        const vents = box(1.0, 0.5, 0.05, new THREE.MeshBasicMaterial({ color: 0xff8a2a }), gx - 0.3, S + 0.7, -1.62);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.8), glowMat.clone());
        glow.material.color.set(0xff8a3a); glow.position.set(gx - 0.3, S + 0.9, -1.5); add(glow);
        const gl = new THREE.PointLight(0xff8a3a, 3, 9, 1.6); gl.position.set(gx - 0.3, S + 1.2, -1.2); scene.add(gl);
        anim.push((t) => {
            const f = 0.6 + 0.4 * Math.abs(Math.sin(t * 17) * Math.sin(t * 4.3)) + (Math.random() > 0.97 ? 0.5 : 0);
            gl.intensity = 3.2 * f; glow.material.opacity = 0.5 * f; vents.material.color.setRGB(1, 0.45 * f + 0.15, 0.1);
        });
        stencil(gx, S + 2.0, -1.62, 'ДГУ-2 · В РАБОТЕ', 1.3, '#c9a71b', '#1b1a12', 9);
        // переборка Б-2
        const bs = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), signMaterial(['ПЕРЕБОРКА Б-2', 'К ПЛАТФОРМЕ «СОЛНЕЧНАЯ»'], { w: 1024, h: 256, bg: '#17372f', seed: 45 }));
        bs.position.set(115.0, S + 2.9, -2.9); add(bs);
        [-1.05, 1.05].forEach((z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), decalMaterial((g, W, H) => {
                for (let y = -H; y < H * 2; y += 56) { g.fillStyle = '#b89b17'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y - 28); g.lineTo(W, y + 4); g.lineTo(0, y + 32); g.fill(); }
                g.fillStyle = 'rgba(15,15,10,0.65)'; g.fillRect(0, 0, W, H);
                g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#b89b17'; g.fillRect(0, 0, W, H);
            }, 64, 256));
            m.position.set(116.0, S + 1.6, z + (z > 0 ? 0.1 : -0.1)); add(m);
        });
        // тёплый отсвет из-за переборки
        const leak = new THREE.PointLight(0xffc98a, 3.5, 14, 1.4); leak.position.set(120, S + 2.0, -0.5); scene.add(leak);
    }

    // ================= платформа «Солнечной» (x 116…142, пол S) =================
    {
        const L = ZONES.sunny.left, R = ZONES.sunny.right;
        // мраморная облицовка стены: узор из прожилок, часть плит обвалилась
        function marbleTex(seed) {
            const [c, g] = canvas(512, 512);
            const r = mkRnd(seed);
            g.fillStyle = '#d9d6cb'; g.fillRect(0, 0, 512, 512);
            for (let i = 0; i < 22; i++) {
                g.strokeStyle = `rgba(${90 + r() * 40},${95 + r() * 40},${100 + r() * 40},${0.12 + r() * 0.25})`;
                g.lineWidth = 1 + r() * 3; g.beginPath();
                let x = r() * 512, y = 0; g.moveTo(x, y);
                for (let k = 0; k < 14; k++) { x += (r() - 0.5) * 120; y += 40; g.lineTo(x, y); }
                g.stroke();
            }
            grime(g, 512, 512, r, 120);
            return toTex(c, true);
        }
        const marble = new THREE.MeshStandardMaterial({ map: marbleTex(2), roughness: 0.25, metalness: 0.05, color: 0xb8b8b0 });
        for (let x = L; x < R; x += 2.0) {
            if (rnd() < 0.22) continue; // обвалившаяся плита: видна бетонная стена
            const slab = box(1.94, 3.4, 0.1, marble, x + 1.0, S + 1.7, -3.1);
            slab.rotation.z = (rnd() - 0.5) * 0.01;
            if (rnd() < 0.2) slab.scale.y = 0.55 + rnd() * 0.3, slab.position.y = S + 3.4 - 1.7 * slab.scale.y;
        }
        box(R - L, 8.0, 0.3, wetConcrete, (L + R) / 2, S + 3.5, -3.25);
        box(R - L, 0.2, 0.14, new THREE.MeshStandardMaterial({ color: 0x3a3a34, roughness: 0.7 }), (L + R) / 2, S + 3.5, -3.05);
        // упавшие плиты и крошка
        for (let i = 0; i < 5; i++) {
            const s = box(1.6 + rnd() * 0.5, 0.1, 0.9, marble, L + 5 + i * 4.4 + rnd() * 2, S + 0.08 + (i % 2) * 0.06, -2.2 + rnd() * 1.6);
            s.rotation.set(0.0, rnd() * 1.2, (rnd() - 0.5) * 0.3);
        }
        for (let i = 0; i < 80; i++) { const s = 0.04 + rnd() * 0.14; const c = box(s * 1.6, s, s, marble, L + 1 + rnd() * 24, S + s / 2, -2.4 + rnd() * 3); c.rotation.set(rnd(), rnd(), rnd()); }
        // колонны с мрамором
        [122.0, 132.0].forEach((x) => {
            box(0.9, 3.8, 0.9, marble, x, S + 1.9, 0.55);
            box(1.0, 0.2, 1.0, new THREE.MeshStandardMaterial({ color: 0x4a4a42, roughness: 0.7 }), x, S + 3.9, 0.55);
            box(0.9, 4.4, 0.9, concreteMat, x, S + 6.2, 0.55);
        });
        // потолок выше и теплее
        box(R - L, 0.9, 4.6, new THREE.MeshStandardMaterial({ color: 0x2b302e, roughness: 1, map: concreteMat.map }), (L + R) / 2, S + 6.6, -1.0);
        // вывеска и роспись-солнце
        const sun = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.4), decalMaterial((g, w, h) => {
            g.fillStyle = '#243d4d'; g.fillRect(0, 0, w, h);
            g.translate(w / 2, h * 0.62);
            g.strokeStyle = '#e8b83a'; g.lineWidth = 8;
            for (let i = -5; i <= 5; i++) { const a = -Math.PI / 2 + i * 0.28; g.beginPath(); g.moveTo(Math.cos(a) * 90, Math.sin(a) * 90); g.lineTo(Math.cos(a) * 150, Math.sin(a) * 150); g.stroke(); }
            g.fillStyle = '#f3c84a'; g.beginPath(); g.arc(0, 0, 80, Math.PI, 0); g.fill();
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.fillStyle = '#efece0'; g.font = 'bold 54px Arial'; g.textAlign = 'center'; g.fillText('СОЛНЕЧНАЯ', w / 2, h - 40);
            grime(g, w, h, mkRnd(11), 180);
        }, 512, 300));
        sun.position.set(128.0, S + 2.2, -3.0); add(sun);
        // контрольный пункт: фонарь, табличка, ящик
        const cp = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.5), signMaterial(['КОНТРОЛЬНЫЙ ПУНКТ'], { w: 768, h: 192, bg: '#17372f', seed: 52 }));
        cp.position.set(120.5, S + 2.4, -2.8); add(cp);
        const lant = lights.fixture(119.6, S + 1.2, -1.9, 0xffc47a, true, 0.15, [3.2, 2.4]);
        const lb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), lant); lb.position.set(119.6, S + 1.2, -1.9); add(lb);
        box(0.5, 0.9, 0.5, wood, 119.6, S + 0.45, -1.9);
        // тёплые лампы потолка
        [124, 130, 136].forEach((x, i) => {
            const f = lights.fixture(x, S + 5.6, -1.6, 0xffe0a8, true, 0.2, [3.4, 2.4]);
            box(1.5, 0.1, 0.2, dark, x, S + 5.8, -1.6);
            box(1.3, 0.06, 0.06, f, x, S + 5.7, -1.6);
        });
        // скамьи и жёлтая линия
        [125.0, 135.0].forEach((x) => {
            box(1.9, 0.07, 0.5, wood, x, S + 0.5, -2.2);
            box(1.9, 0.5, 0.06, wood, x, S + 0.85, -2.45).rotation.x = -0.1;
            [-0.85, 0.85].forEach((dx) => box(0.06, 0.5, 0.45, dark, x + dx, S + 0.25, -2.2));
        });
        box(R - L, 0.012, 0.28, new THREE.MeshStandardMaterial({ color: 0x7a6d1c, roughness: 0.9 }), (L + R) / 2, S + 0.006, EDGE - 0.35);
        box(R - L, 0.1, 0.12, new THREE.MeshStandardMaterial({ color: 0x5d5c57, roughness: 0.9 }), (L + R) / 2, S + 0.05, EDGE - 0.05);
        // тёплые блики на воде
        for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(1.0 + rnd(), 24), puddleMat); p.rotation.x = -Math.PI / 2; p.scale.set(1.6, 1, 0.5); p.position.set(L + 3 + i * 4.2, S + 0.014, -1 + rnd() * 1.5); add(p); }
    }

    return { update(px, t) { anim.forEach((f) => f(t)); } };
}
