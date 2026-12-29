import * as THREE from 'three';
import { buildHall } from './decor_hall.js';
import { buildInner } from './decor_inner.js';
import { makeLights } from './gfx.js';

// «Тихая ветка»: переход со станции «Безымянная» на «Солнечную».
// Зоны: 1 платформа -> 2 технический мостик -> 3 вентиляционный ход «Горло» -> 4 коллектор -> 5 шлюз и выход.
// Игрок всегда на плоскости z = 0; всё, что глубже/ближе, — оформление и пути на переднем плане.

export const F = 0.4;      // платформа «Безымянной»
export const C = F - 1.6;  // пол вентиляции-выхода и коллектора
export const S = 1.2;      // платформа «Солнечной» (выше)
export const EDGE = 1.0;   // край платформы (z)
export const BORE = { r: 3.9, y: 1.9, z: 2.2 };

// Вентиляция «Горло»: плоский участок, затем уклон вниз ступенями
export const VENT = { x0: 35, flatEnd: 48, stepW: 0.5, n: 13, x1: 60, shaftL: 41.4, shaftR: 42.6 };
VENT.dy = (F - C) / VENT.n;
VENT.slopeEnd = VENT.flatEnd + VENT.stepW * VENT.n; // 54.5
export function ventFloorY(x) {
    if (x <= VENT.flatEnd) return F;
    if (x >= VENT.slopeEnd) return C;
    return F - VENT.dy * (Math.floor((x - VENT.flatEnd) / VENT.stepW) + 1);
}

export const ZONES = {
    hall: { left: -9, right: 35 },
    bridge: { rampX: 15, rampN: 20, rampStep: 0.325, rise: 0.13, deckL: 21.5, deckR: 34.0, deckY: F + 2.6 },
    corridor: { left: 54.5, right: 96.2, sagL: 78, sagR: 84, sagDepth: 0.6, pipeL: 77.5, pipeR: 85 },
    ramp: { x0: 100, n: 18, stepW: 0.65 },
    sunny: { left: 116.2, right: 142 }
};

export function createLevel(scene) {
    const texLoader = new THREE.TextureLoader();
    function setupTex(tex, rx = 1, ry = 1) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(rx, ry);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        return tex;
    }
    const linear = (t) => { t.colorSpace = THREE.NoColorSpace; return t; };
    const PH = 'textures/polyhaven/';

    // ---------- материалы ----------
    const floorMat = new THREE.MeshStandardMaterial({
        map: setupTex(texLoader.load(PH + 'worn_tile_floor/diff.jpg')),
        roughnessMap: linear(setupTex(texLoader.load(PH + 'worn_tile_floor/rough.jpg'))),
        normalMap: linear(setupTex(texLoader.load(PH + 'worn_tile_floor/nor.jpg'))),
        roughness: 0.85, metalness: 0.0, color: 0xffffff
    });
    const wallTex = {
        diff: setupTex(texLoader.load('textures/cracked_concrete_wall_1k.gltf/textures/cracked_concrete_wall_diff_1k.jpg')),
        rough: linear(setupTex(texLoader.load('textures/cracked_concrete_wall_1k.gltf/textures/cracked_concrete_wall_rough_1k.jpg'))),
        norm: linear(setupTex(texLoader.load('textures/cracked_concrete_wall_1k.gltf/textures/cracked_concrete_wall_nor_gl_1k.jpg')))
    };
    const concreteMat = new THREE.MeshStandardMaterial({
        map: wallTex.diff, roughnessMap: wallTex.rough, normalMap: wallTex.norm,
        roughness: 0.95, metalness: 0.05, color: 0x7b827e
    });
    const rust = {
        diff: setupTex(texLoader.load(PH + 'rusty_metal_02/diff.jpg')),
        rough: linear(setupTex(texLoader.load(PH + 'rusty_metal_02/rough.jpg'))),
        norm: linear(setupTex(texLoader.load(PH + 'rusty_metal_02/nor.jpg')))
    };
    const steelMat = new THREE.MeshStandardMaterial({
        map: rust.diff, roughnessMap: rust.rough, normalMap: rust.norm,
        color: 0x6a645e, roughness: 1.0, metalness: 0.3
    });
    const pipeMat = steelMat.clone();
    pipeMat.side = THREE.DoubleSide;

    function worldUV(geo, scale, o = [0, 0, 0]) {
        const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i) + o[0], y = p.getY(i) + o[1], z = p.getZ(i) + o[2];
            const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
            if (ay >= ax && ay >= az) uv.setXY(i, x * scale, z * scale);
            else if (az >= ax) uv.setXY(i, x * scale, y * scale);
            else uv.setXY(i, z * scale, y * scale);
        }
    }

    const solids = [];
    // Видимый бокс (+ коллизия). visible=false — только коллизия.
    function solidBox(left, right, bottom, top, zBack, zFront, mat, uvScale = 0.5, collide = true, visible = true) {
        const w = right - left, h = top - bottom, d = zFront - zBack;
        const cx = (left + right) / 2, cy = (bottom + top) / 2, cz = (zBack + zFront) / 2;
        let mesh = null;
        if (visible) {
            const geo = new THREE.BoxGeometry(w, h, d);
            worldUV(geo, uvScale, [cx, cy, cz]);
            mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(cx, cy, cz);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            scene.add(mesh);
        }
        const block = { x: cx, bottom, top, left, right, w, h, d, mesh };
        if (collide) solids.push(block);
        return block;
    }
    const col = (left, right, bottom, top) => solidBox(left, right, bottom, top, -1.5, 1.5, null, 0, true, false);

    // ================= ЗОНА 1–2: платформа «Безымянной» =================
    solidBox(ZONES.hall.left, ZONES.hall.right, F - 12, F, -3.2, EDGE, floorMat);
    solids.push({ x: -8.0, bottom: 0, top: 10, left: -9.0, right: -7.1, w: 1.9, h: 10, d: 6.0 }); // обрушенная лестница слева

    col(29.0, 31.2, F, F + 0.9);          // завал из скамеек у двери С-04 (перепрыгнуть)
    col(8.2, 10.0, F + 1.02, F + 2.6);    // рекламный короб: пролезть пригнувшись

    // мостик: доска-пандус с планками (ступени ≤ 13 см проходятся шагом) и настил
    const B = ZONES.bridge;
    for (let i = 0; i < B.rampN; i++) {
        const l = B.rampX + i * B.rampStep;
        col(l, l + B.rampStep, F, F + B.rise * (i + 1));
    }
    col(B.deckL, B.deckR, B.deckY - 0.35, B.deckY);

    // ================= ЗОНА 3: вентиляция «Горло» =================
    col(VENT.x0, VENT.flatEnd, F - 12, F);
    for (let i = 0; i < VENT.n; i++) {
        const l = VENT.flatEnd + i * VENT.stepW;
        col(l, l + VENT.stepW, C - 12, F - VENT.dy * (i + 1));
    }
    col(VENT.slopeEnd, ZONES.corridor.left + 0.01, C - 12, C);
    const CEIL = 0.75; // зазор 0,75 м: только ползком; в шахте-тупике потолка нет
    col(VENT.x0, VENT.shaftL, F + CEIL, F + 9);
    col(VENT.shaftR, VENT.flatEnd, F + CEIL, F + 9);
    for (let i = 0; i < VENT.n; i++) {
        const l = VENT.flatEnd + i * VENT.stepW;
        col(l, l + VENT.stepW, F - VENT.dy * (i + 1) + CEIL, F + 9);
    }
    col(VENT.slopeEnd, VENT.x1, C + CEIL, F + 9);

    // ================= ЗОНА 4: коллектор =================
    const K = ZONES.corridor;
    col(K.left, VENT.x1, C - 12, C); // продолжение пола вентиляции
    solidBox(VENT.x1, K.sagL, C - 12, C, -3.0, 1.2, floorMat, 0.5);
    // просадка со ступенчатыми краями (шаг 0,12 м — проходится без прыжка, можно выбраться и ползком)
    const SN = 5, SW = 0.4;
    for (let i = 0; i < SN; i++) {
        const top = C - K.sagDepth * (i + 1) / SN;
        solidBox(K.sagL + i * SW, K.sagL + (i + 1) * SW, C - 12, top, -3.0, 1.2, floorMat, 0.5);
        solidBox(K.sagR - (i + 1) * SW, K.sagR - i * SW, C - 12, top, -3.0, 1.2, floorMat, 0.5);
    }
    solidBox(K.sagL + SN * SW, K.sagR - SN * SW, C - 12, C - K.sagDepth, -3.0, 1.2, floorMat, 0.5);
    solidBox(K.sagR, K.right, C - 12, C, -3.0, 1.2, floorMat, 0.5);
    col(K.pipeL, K.pipeR, C + 1.12, C + 1.7); // низкая связка труб: пригнуться

    // створка во всю ширину прохода; замок/толкание — в main.js
    function makeDoor(x, y, name) {
        const gateMat = new THREE.MeshStandardMaterial({ color: 0x4d5558, roughness: 0.6, metalness: 0.65, map: rust.diff });
        solidBox(x - 0.2, x + 0.2, y - 12, y + 6, -3.2, -1.0, gateMat, 0.5, false);
        solidBox(x - 0.2, x + 0.2, y - 12, y + 6, 1.0, 1.4, gateMat, 0.5, false);
        solidBox(x - 0.2, x + 0.2, y + 3.2, y + 6, -1.0, 1.0, gateMat, 0.5, false);
        solids.push({ x, bottom: y + 3.2, top: y + 9, left: x - 0.2, right: x + 0.2, w: 0.4, h: 5.8, d: 3.0 });
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.5, metalness: 0.85 });
        [-1.05, 1.05].forEach((z) => {
            const fr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.25, 0.16), frameMat);
            fr.position.set(x, y + 1.6, z);
            scene.add(fr);
        });
        const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2211 });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.14), ledMat);
        led.position.set(x - 0.34, y + 1.55, 1.25);
        scene.add(led);
        const light = new THREE.PointLight(0xff2211, 2.0, 4.0);
        light.position.set(x - 0.45, y + 1.55, 1.35);
        scene.add(light);
        const pivot = new THREE.Group();
        pivot.position.set(x, y, -0.96);
        scene.add(pivot);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.16, 1.92),
            new THREE.MeshStandardMaterial({ color: 0x4a5258, roughness: 0.55, metalness: 0.85, map: rust.diff }));
        leaf.position.set(0, 1.58, 0.96);
        leaf.castShadow = true;
        pivot.add(leaf);
        const collider = { x, bottom: y, top: y + 3.2, left: x - 0.2, right: x + 0.2, w: 0.4, h: 3.2, d: 3.0 };
        solids.push(collider);
        return { name, x, y, pivot, collider, ledMat, light, open: false };
    }
    const lockDoor = makeDoor(96.0, C, 'lock');

    // ================= ЗОНА 5: пандус, переборка, «Солнечная» =================
    const R5 = ZONES.ramp;
    solidBox(K.right, R5.x0, C - 12, C, -3.0, 1.2, floorMat, 0.5);
    for (let i = 0; i < R5.n; i++) {
        const l = R5.x0 + i * R5.stepW;
        col(l, l + R5.stepW, C - 12, C + ((S - C) / R5.n) * (i + 1));
    }
    const rampEnd = R5.x0 + R5.n * R5.stepW; // 111.7
    solidBox(rampEnd, ZONES.sunny.left, S - 12, S, -3.0, 1.2, floorMat, 0.5);
    const bulkhead = makeDoor(116.0, S, 'bulkhead');
    solidBox(ZONES.sunny.left, ZONES.sunny.right, S - 12, S, -3.2, EDGE, floorMat, 0.5);
    solids.push({ x: 143, bottom: 0, top: 14, left: 141, right: 145, w: 4, h: 14, d: 6 });

    // ================= пути и тоннели на переднем плане =================
    function buildTrack(X0, X1, top) {
        const len = X1 - X0, cx = (X0 + X1) / 2;
        let sd = 91;
        const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        const bed = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 6.2), new THREE.MeshStandardMaterial({ color: 0x262725, roughness: 1 }));
        bed.position.set(cx, top - 0.7, EDGE + 3.1);
        bed.receiveShadow = true;
        scene.add(bed);
        const rockCount = Math.round(len * 22);
        const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), rockCount);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
        for (let i = 0; i < rockCount; i++) {
            const s = 0.6 + rnd() * 1.1;
            e.set(rnd() * 6, rnd() * 6, rnd() * 6); q.setFromEuler(e);
            m4.compose(new THREE.Vector3(X0 + rnd() * len, top + 0.01 + rnd() * 0.04, EDGE + 0.1 + rnd() * 6.0), q, new THREE.Vector3(s, s * 0.6, s));
            rocks.setMatrixAt(i, m4);
            const g = 0.05 + rnd() * 0.08;
            rocks.setColorAt(i, c.setRGB(g, g * 0.98, g * 0.94));
        }
        scene.add(rocks);
        const sCount = Math.floor(len / 0.65);
        const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.17, 2.75), new THREE.MeshStandardMaterial({ color: 0x6b6862, roughness: 1 }), sCount);
        for (let i = 0; i < sCount; i++) {
            e.set(0, (rnd() - 0.5) * 0.05, 0); q.setFromEuler(e);
            m4.compose(new THREE.Vector3(X0 + i * 0.65, top + 0.06, EDGE + 2.8 + (rnd() - 0.5) * 0.08), q, new THREE.Vector3(1, 1, 1));
            sleepers.setMatrixAt(i, m4);
            const g = 0.75 + rnd() * 0.25;
            sleepers.setColorAt(i, c.setRGB(g, g, g));
        }
        sleepers.castShadow = true; sleepers.receiveShadow = true;
        scene.add(sleepers);
        const railMat = steelMat.clone();
        railMat.color.set(0x8a7e74); railMat.metalness = 0.55;
        [EDGE + 1.1, EDGE + 2.55].forEach((z) => {
            [[0.03, 0.15, 0.165], [0.12, 0.04, 0.24], [0.045, 0.085, 0.325]].forEach(([h, w, y]) => {
                const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, w), railMat);
                m.position.set(cx, top + y, z);
                m.castShadow = true;
                scene.add(m);
            });
        });
        const contact = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.1), railMat);
        contact.position.set(cx, top + 0.34, EDGE + 0.45);
        scene.add(contact);
        const puddleMat = new THREE.MeshStandardMaterial({ color: 0x060d10, roughness: 0.03, metalness: 0.4, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        for (let i = 0; i < Math.round(len / 3.5); i++) {
            const p = new THREE.Mesh(new THREE.CircleGeometry(0.5 + rnd() * 1.3, 24), puddleMat);
            p.rotation.x = -Math.PI / 2;
            p.scale.set(1.8 + rnd() * 2.2, 1, 0.5 + rnd() * 0.6);
            p.position.set(X0 + rnd() * len, top + 0.06, EDGE + 0.5 + rnd() * 4.6);
            scene.add(p);
        }
    }
    buildTrack(-60, 100, F - 1.45);
    buildTrack(116, 190, S - 1.45);

    // полукруглая обделка перегона (cutaway)
    function liningTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        const g = c.getContext('2d');
        let seed = 17;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        g.fillStyle = '#5a5d59'; g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 5000; i++) { const v = 70 + rnd() * 50; g.fillStyle = `rgba(${v},${v},${v - 4},0.35)`; g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 3); }
        for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '25,35,30' : '190,200,185'},${0.06 + rnd() * 0.1})`; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 14 + rnd() * 50, 0, 6.283); g.fill(); }
        for (let i = 0; i < 60; i++) { const x = rnd() * 512, y = rnd() * 400, l = 40 + rnd() * 200; const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(210,215,200,0.22)'); gr.addColorStop(1, 'rgba(210,215,200,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + rnd() * 4, l); }
        g.strokeStyle = 'rgba(14,16,14,0.85)'; g.lineWidth = 6; g.strokeRect(0, 0, 512, 512);
        g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
    }
    const liningMat = new THREE.MeshStandardMaterial({ map: liningTexture(), roughness: 0.92, metalness: 0.05, color: 0xa6aaa4, side: THREE.BackSide, vertexColors: true });
    function bore(x0, x1, fade, dy = 0) {
        const len = x1 - x0;
        const geo = new THREE.CylinderGeometry(BORE.r, BORE.r, len, 48, 1, true, Math.PI / 2, Math.PI);
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * BORE.r / 2, uv.getY(i) * len / 2);
        geo.rotateZ(Math.PI / 2);
        geo.translate((x0 + x1) / 2, BORE.y + dy, BORE.z);
        const pos = geo.attributes.position;
        const colA = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
            let k = 1;
            if (fade === 'left') k = Math.min(1, Math.max(0.02, (pos.getX(i) - x0) / len * 1.5));
            if (fade === 'right') k = Math.min(1, Math.max(0.02, (x1 - pos.getX(i)) / len * 1.5));
            colA[i * 3] = colA[i * 3 + 1] = colA[i * 3 + 2] = k;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
        const m = new THREE.Mesh(geo, liningMat);
        m.receiveShadow = true;
        scene.add(m);
    }
    bore(-70, -9, 'left');
    bore(142, 210, 'right', S - F);

    // ================= ящики и предметы =================
    const crateMat = new THREE.MeshStandardMaterial({
        map: setupTex(texLoader.load('textures/crate.gif')),
        roughness: 0.65, metalness: 0.1, color: 0x8a9299
    });
    const crateH = 1.1;
    const crates = [
        { startX: 3.0, startY: F + crateH / 2, x: 3.0, y: F + crateH / 2, w: 1.1, h: crateH, velY: 0, mesh: null },
        { startX: 89.0, startY: C + crateH / 2, x: 89.0, y: C + crateH / 2, w: 1.1, h: crateH, velY: 0, mesh: null }
    ];
    crates.forEach((c) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.w), crateMat);
        box.position.set(c.x, c.y, 0);
        box.castShadow = true; box.receiveShadow = true;
        scene.add(box);
        c.mesh = box;
    });

    const lootItems = [
        { id: 1, name: 'Стальная полоса (обломок пилки)', x: 13.4, y: F + 0.95, mesh: null, collected: false },
        { id: 2, name: 'Жёсткая спица', x: 31.4, y: ZONES.bridge.deckY + 0.4, mesh: null, collected: false },
        { id: 3, name: 'Маслёнка', x: 51.9, y: ventFloorY(51.9) + 0.4, mesh: null, collected: false }
    ];
    // маленькие предметы по названию: пилка-полоса, спица, маслёнка
    const metal = (c, m = 0.85, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, emissive: 0x151515 });
    const part = (g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
    function makeLoot(id) {
        const g = new THREE.Group();
        if (id === 1) { // обломок ножовочного полотна с зубьями
            const st = metal(0x9aa0a4);
            part(g, new THREE.BoxGeometry(0.36, 0.035, 0.07), st, 0, 0, 0);
            for (let i = 0; i < 12; i++) part(g, new THREE.BoxGeometry(0.014, 0.03, 0.02), st, -0.165 + i * 0.03, 0, 0.045);
            part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8), metal(0x222222), -0.16, 0, 0, Math.PI / 2);
            g.rotation.set(0.5, 0, 0.3);
        } else if (id === 2) { // велосипедная спица со шляпкой
            const st = metal(0xb4b8ba, 0.9, 0.3);
            part(g, new THREE.CylinderGeometry(0.006, 0.006, 0.46, 6), st, 0, 0, 0, 0, 0, Math.PI / 2);
            part(g, new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8), st, -0.23, 0, 0, 0, 0, Math.PI / 2);
            part(g, new THREE.CylinderGeometry(0.006, 0.006, 0.08, 6), st, 0.255, 0.02, 0, 0, 0, Math.PI / 2 - 0.5);
            g.rotation.set(0.4, 0, 0.2);
        } else { // маслёнка: жестяной корпус, носик, ручка
            const tin = metal(0x7a6a3a, 0.7, 0.5);
            part(g, new THREE.CylinderGeometry(0.06, 0.07, 0.12, 14), tin, 0, 0, 0);
            part(g, new THREE.CylinderGeometry(0.058, 0.06, 0.02, 14), metal(0x555555), 0, 0.07, 0);
            part(g, new THREE.CylinderGeometry(0.008, 0.02, 0.2, 8), tin, 0.12, 0.08, 0, 0, 0, -1.0);
            part(g, new THREE.TorusGeometry(0.05, 0.007, 6, 12, Math.PI), tin, -0.07, 0.02, 0, 0, 0, Math.PI / 2 + Math.PI);
            g.rotation.set(0.2, 0, 0);
        }
        g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        return g;
    }
    lootItems.forEach((item) => {
        const wrap = new THREE.Group(); // wrap крутится вокруг оси Y в main.js
        wrap.add(makeLoot(item.id));
        wrap.scale.setScalar(1.7);
        wrap.position.set(item.x, item.y - 0.15, 0);
        scene.add(wrap);
        item.mesh = wrap;
    });

    // ================= оформление =================
    const decorRoot = new THREE.Group();
    scene.add(decorRoot);
    const lights = makeLights(scene, decorRoot);
    const ctx = {
        lights, decorRoot,
        F, C, S, EDGE, BORE, VENT, ZONES, ventFloorY, solids, steelMat, pipeMat, concreteMat, floorMat, liningMat,
        lockDoor, bulkhead, solidBox
    };
    const hall = buildHall(scene, ctx);
    const inner = buildInner(scene, ctx);

    return {
        update(px, t) { lights.update(px, t); hall.update(px, t); inner.update(px, t); },
        solids, crates, lootItems,
        doors: { lock: lockDoor, bulkhead },
        c04: { x: 31.5, y: F },
        bench: { x: 68.0, y: C },
        creak: { x0: 25.0, x1: 29.0, minY: 2.5 },
        walkTo: 128.0,
        checkpoints: [
            { x: 56.0, spawnX: 57.0, spawnY: C },
            { x: 97.0, spawnX: 98.0, spawnY: C },
            { x: 117.0, spawnX: 118.0, spawnY: S }
        ]
    };
}
