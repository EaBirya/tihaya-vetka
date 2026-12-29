import * as THREE from 'three';
import { mkRnd, canvas, toTex, grime, tileTexture, signMaterial, decalMaterial, cloneCanvasTex } from './gfx.js';

// Зоны 1–3: платформа «Безымянной», технический мостик, вентиляция «Горло».
export function buildHall(scene, ctx) {
    const { F, C, EDGE, VENT, ZONES, ventFloorY, steelMat, pipeMat, concreteMat, floorMat, liningMat, lights, decorRoot: root } = ctx;
    const rnd = mkRnd(41);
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
    const dark = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.7, metalness: 0.5 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x2f261d, roughness: 1 });
    const rubble = new THREE.MeshStandardMaterial({ color: 0x4a4b47, roughness: 1 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xaed4d8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, side: THREE.DoubleSide });

    // ---------- задняя стена с провалом разрушенной лестницы ----------
    const STAIR_X = -4.5, RP = 2.1, SPH = 1.5;
    function archPath(path, cx, fy) {
        path.moveTo(cx - RP, fy); path.lineTo(cx + RP, fy); path.lineTo(cx + RP, fy + SPH);
        path.absarc(cx, fy + SPH, RP, 0, Math.PI, false); path.lineTo(cx - RP, fy);
        return path;
    }
    {
        const s = new THREE.Shape();
        s.moveTo(-9, F - 1.5); s.lineTo(35, F - 1.5); s.lineTo(35, 9.5); s.lineTo(-9, 9.5); s.lineTo(-9, F - 1.5);
        s.holes = [archPath(new THREE.Path(), STAIR_X, F)];
        const geo = new THREE.ShapeGeometry(s, 20);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.3, pos.getY(i) * 0.3);
        const m = new THREE.Mesh(geo, concreteMat);
        m.position.z = -3.2; m.receiveShadow = true;
        add(m);
    }

    // ---------- облицовка: низкая, сильно побитая плитка ----------
    const tileTex = tileTexture();
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, alphaTest: 0.5, roughness: 0.4, side: THREE.DoubleSide, vertexColors: true, color: 0xc8c8bc });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x25382f, roughness: 0.7 });
    function tilePiece(a, b, H, leftArch, rightArch) {
        const fy = F, top = fy + H;
        const th = Math.asin(Math.min(0.99, (H - SPH) / RP));
        const s = new THREE.Shape();
        s.moveTo(a, fy);
        if (rightArch !== null) {
            s.lineTo(rightArch - RP, fy); s.lineTo(rightArch - RP, fy + SPH);
            s.absarc(rightArch, fy + SPH, RP, Math.PI, Math.PI - th, true);
        } else { s.lineTo(b, fy); s.lineTo(b, top); }
        if (leftArch !== null) {
            s.lineTo(leftArch + RP * Math.cos(th), top);
            s.absarc(leftArch, fy + SPH, RP, th, 0, true);
            s.lineTo(leftArch + RP, fy);
        } else { s.lineTo(a, top); s.lineTo(a, fy); }
        const geo = new THREE.ShapeGeometry(s, 14);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        const colr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
            uv.setXY(i, pos.getX(i) / 2.4, (pos.getY(i) - fy) / 1.2);
            const k = (pos.getY(i) - fy) / H;
            const v = 0.4 + 0.45 * Math.sin(Math.min(k * 1.3, 1) * Math.PI * 0.6 + 0.1);
            colr[i * 3] = v; colr[i * 3 + 1] = v; colr[i * 3 + 2] = v * 0.95;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
        const m = new THREE.Mesh(geo, tileMat);
        m.position.z = -3.19; m.receiveShadow = true;
        add(m);
        box(Math.max(0.2, b - a), 0.16, 0.1, trimMat, (a + b) / 2, top + 0.08, -3.14);
    }
    tilePiece(-9, STAIR_X - RP, 2.6, null, STAIR_X);
    tilePiece(STAIR_X + RP, 35, 2.6, STAIR_X, null);

    // обрушенная лестница слева: ниша, ступени, завал и скрученные перила
    {
        const arch = new THREE.Shape();
        archPath(arch, 0, 0);
        const g = new THREE.ExtrudeGeometry(arch, { depth: 8, bevelEnabled: false, curveSegments: 16 });
        const pos = g.attributes.position;
        const colr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { const k = (8 - pos.getZ(i)) / 8; colr[i * 3] = colr[i * 3 + 1] = colr[i * 3 + 2] = 0.75 - 0.65 * k; }
        g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
        const passMat = new THREE.MeshStandardMaterial({ map: cloneCanvasTex(liningMat.map, 0.5, 0.5), roughness: 0.95, color: 0x9a9e98, side: THREE.BackSide, vertexColors: true });
        const n = new THREE.Mesh(g, [new THREE.MeshBasicMaterial({ visible: false }), passMat]);
        n.position.set(STAIR_X, F, -3.2 - 8);
        add(n);
        for (let i = 0; i < 9; i++) { const h = 0.2 * (i + 1); box(RP * 2 - 0.5, h, 0.56, concreteMat, STAIR_X, F + h / 2, -3.9 - i * 0.56); }
        for (let i = 0; i < 70; i++) {
            const dx = (rnd() - 0.5) * (RP * 2 - 0.2);
            const maxH = SPH + Math.sqrt(Math.max(0, RP * RP - dx * dx)) - 0.2;
            const s = 0.2 + rnd() * 0.55;
            const r = box(s * 1.5, s, s * 1.2, rubble, STAIR_X + dx, F + rnd() * Math.min(maxH, 2.4), -3.45 - rnd() * 1.4);
            r.rotation.set(rnd(), rnd(), rnd());
        }
        // перила, вырванные и свисающие на платформу
        const r1 = tube(0.035, 2.6, dark, STAIR_X + 1.1, F + 0.9, -2.6, 'y');
        r1.rotation.set(0.6, 0, 0.9);
        const r2 = tube(0.035, 2.0, dark, STAIR_X - 1.5, F + 0.5, -2.3, 'y');
        r2.rotation.set(1.2, 0, -0.5);
        // обломки ступеней на платформе (место, где мальчик сошёл вниз)
        for (let i = 0; i < 14; i++) { const s = 0.15 + rnd() * 0.3; const r = box(s * 1.5, s, s, rubble, STAIR_X + (rnd() - 0.5) * 4.5, F + s / 2, -2.6 + rnd() * 2.4); r.rotation.set(rnd(), rnd(), rnd()); }
    }

    // ---------- низкий свод: плита перекрытия, рёбра, трещины, провисшие плафоны ----------
    {
        const slab = box(44, 1.3, 4.4, new THREE.MeshStandardMaterial({ color: 0x2b302e, roughness: 1, map: concreteMat.map }), 13, F + 5.9, -1.1);
        for (let x = -7; x < 35; x += 4.6) box(0.5, 0.45, 4.3, concreteMat, x, F + 5.05, -1.1);
        const crack = decalMaterial((g, w, h) => {
            g.strokeStyle = 'rgba(8,8,8,0.8)'; g.lineWidth = 3;
            for (let k = 0; k < 4; k++) { g.beginPath(); let x = 20 + k * 120, y = 5; g.moveTo(x, y); for (let i = 0; i < 9; i++) { x += (Math.random() - 0.5) * 36; y += 12 + Math.random() * 10; g.lineTo(x, y); } g.stroke(); }
        }, 512, 128);
        const cr = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), crack);
        cr.position.set(9, F + 5.0, 1.12);
        // трещины рисуем на лицевой кромке плиты
        add(cr);
    }
    // толстые трубы по стене в рыжей коррозии, с фланцами и каплями
    function pipeRun(x1, x2, y, z, r) {
        tube(r, x2 - x1, pipeMat, (x1 + x2) / 2, y, z, 'x');
        for (let x = x1 + 1.5 + rnd() * 2; x < x2 - 1; x += 3.2 + rnd() * 2) tube(r * 1.22, 0.16, pipeMat, x, y, z, 'x');
    }
    pipeRun(-9, 35, F + 3.0, -2.95, 0.15);
    pipeRun(-9, 35, F + 3.75, -2.8, 0.34);
    pipeRun(-9, 35, F + 4.45, -2.65, 0.22);
    [[4.0, 0.22], [24.0, 0.26]].forEach(([x, r]) => {
        tube(r, 6.0, pipeMat, x, F + 2.9, -2.75, 'y');
        for (let y = F + 0.8; y < F + 5.5; y += 1.4) tube(r * 1.25, 0.14, pipeMat, x, y, -2.75, 'y');
    });
    // кабели, свисающие со свода
    function hanging(x, y0, y1, sway = 0.3) {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y0, -1.5), new THREE.Vector3(x + sway * 0.4, (y0 + y1) / 2, -1.3), new THREE.Vector3(x + sway, y1, -1.0)]);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.03, 6), dark);
        add(m);
    }
    [-2, 6.5, 12, 20, 33].forEach((x, i) => hanging(x, F + 5.2, F + 3.2 + (i % 3) * 0.5, 0.2 + rnd() * 0.5));

    // плафоны: провисшие на кабелях, один сорван и болтается
    const lampPos = [-6.5, 1.5, 9.0, 17.5, 26.0, 32.5];
    const swingers = [];
    lampPos.forEach((x, i) => {
        const on = i % 3 !== 0;
        const drop = i === 3 ? 1.7 : 0.7;
        const g = new THREE.Group();
        g.position.set(x, F + 5.2, -1.7);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 14, 1, true), dark);
        shade.material.side = THREE.DoubleSide;
        shade.position.y = -drop;
        const bulb = lights.fixture(x, F + 5.2 - drop - 0.15, -1.7, 0xffe2b0, on, 0.45, [3.4, 2.4]);
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), bulb);
        b.position.y = -drop - 0.12;
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, drop, 5), dark);
        cab.position.y = -drop / 2;
        g.add(shade, b, cab);
        g.rotation.z = (i === 3 ? 0.3 : (rnd() - 0.5) * 0.15);
        add(g);
        swingers.push({ g, base: g.rotation.z, ph: rnd() * 10, amp: i === 3 ? 0.09 : 0.015 });
    });
    anim.push((t) => swingers.forEach((s) => { s.g.rotation.z = s.base + Math.sin(t * 1.3 + s.ph) * s.amp; }));

    // ---------- колонны у края платформы ----------
    const colMap = cloneCanvasTex(tileTex, 0.45, 2.1);
    const colTile = new THREE.MeshStandardMaterial({ map: colMap, alphaTest: 0.5, roughness: 0.42, color: 0x8a8a82 });
    [2.0, 11.0].forEach((x) => {
        const low = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, 0.9), colTile);
        low.position.set(x, F + 1.3, 0.55); low.castShadow = true; add(low);
        box(1.0, 0.16, 1.0, trimMat, x, F + 2.68, 0.55);
        box(0.9, 4.2, 0.9, concreteMat, x, F + 4.85, 0.55);
        box(1.0, 0.25, 1.0, concreteMat, x, F + 0.125, 0.55);
    });

    // ---------- вывески, плакаты, надписи ----------
    function wallSign(x, y, lines, o = {}) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 3.2, o.h || 0.8), signMaterial(lines, o));
        m.position.set(x, y, o.z ?? -3.12); m.rotation.z = o.rot || 0;
        return add(m);
    }
    wallSign(5.0, F + 3.4, ['БЕЗЫМЯННАЯ'], { w: 3.4, h: 0.8, seed: 21 });
    wallSign(24.0, F + 3.3, ['СТАНЦИЯ', 'БЕЗЫМЯННАЯ'], { w: 3.0, h: 0.85, seed: 22, rot: 0.02 });
    const chalk = (x, y, text, size = 54, rot = -0.04, w = 2.6) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.7), decalMaterial((g, W, H) => {
            g.fillStyle = 'rgba(232,230,214,0.78)';
            g.font = `${size}px "Marker Felt","Segoe Print","Comic Sans MS",cursive`;
            g.textAlign = 'center'; g.fillText(text, W / 2, H / 2 + 14);
        }, 512, 150));
        m.position.set(x, y, -3.15); m.rotation.z = rot;
        add(m);
    };
    chalk(0.5, F + 1.7, 'ТИХАЯ ВЕТКА', 62);
    chalk(26.5, F + 1.45, 'ВЕНТИЛЯЦИЯ — ПОД ДВЕРЬЮ →', 40, 0.03, 3.2);
    chalk(17.0, F + 1.5, 'НАВЕРХ — ПО ДОСКЕ', 46, -0.03);
    const poster = (x, y, title, sub, col, rot) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.3), decalMaterial((g, w, h) => {
            g.fillStyle = col; g.fillRect(0, 0, w, h);
            g.fillStyle = 'rgba(255,255,255,0.9)'; g.textAlign = 'center';
            g.font = 'bold 40px Arial'; g.fillText(title, w / 2, 70);
            g.font = '22px Arial'; g.fillText(sub, w / 2, 112);
            g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(40, 140, w - 80, h - 190);
            grime(g, w, h, mkRnd(Math.floor(x * 7)), 80);
            g.clearRect(w - 80, h - 60, 80, 60);
        }, 256, 340));
        m.position.set(x, y, -3.1); m.rotation.z = rot;
        add(m);
    };
    poster(-1.0, F + 1.6, 'ВНИМАНИЕ', 'ЭВАКУАЦИЯ', '#7a2a22', 0.04);
    poster(7.0, F + 1.5, 'МЕТРО', 'ПРОЕЗД 5 р.', '#1f3d57', -0.03);
    poster(20.5, F + 1.7, 'ГО', 'УБЕЖИЩЕ №4', '#6a5a1a', 0.02);

    // ---------- рекламный короб: сорвался с креплений, пролезть под ним пригнувшись ----------
    {
        const adMat = decalMaterial((g, w, h) => {
            g.fillStyle = '#d8d1b2'; g.fillRect(0, 0, w, h);
            g.fillStyle = '#7a1d1d'; g.font = 'bold 74px Arial'; g.textAlign = 'center'; g.fillText('ВСЕГДА', w / 2, 110);
            g.fillStyle = '#222'; g.font = 'bold 54px Arial'; g.fillText('НА СВЯЗИ', w / 2, 180);
            grime(g, w, h, mkRnd(5), 200);
            g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, 40, h);
        }, 512, 256);
        adMat.polygonOffset = false; adMat.depthWrite = true; adMat.transparent = false;
        const grp = new THREE.Group();
        grp.position.set(9.1, F + 1.75, -0.2);
        grp.rotation.z = -0.07;
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.24), dark));
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15), adMat);
        face.position.z = 0.13;
        grp.add(face);
        add(grp);
        tube(0.012, 3.6, dark, 8.45, F + 3.6, -0.2, 'y').rotation.z = 0.12;
        for (let k = 0; k < 6; k++) { const s = box(0.2 + rnd() * 0.2, 0.02, 0.2, glass, 8.4 + rnd() * 1.8, F + 0.015, -0.6 + rnd() * 1.4); s.rotation.y = rnd() * 3; }
    }

    // ---------- киоск печати + компонент №1 ----------
    {
        const x0 = 12.0, x1 = 15.4;
        const kb = new THREE.MeshStandardMaterial({ color: 0x3a4640, roughness: 0.75, metalness: 0.3 });
        box(x1 - x0, 0.08, 1.4, kb, (x0 + x1) / 2, F + 2.4, -2.45);                 // крыша
        box(0.1, 2.4, 1.4, kb, x0, F + 1.2, -2.45); box(0.1, 2.4, 1.4, kb, x1, F + 1.2, -2.45);
        box(x1 - x0, 1.0, 0.12, kb, (x0 + x1) / 2, F + 0.5, -1.75);                 // прилавок
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.4), signMaterial(['ПЕЧАТЬ'], { w: 512, h: 96, bg: '#3a2a1a', seed: 31 }));
        sign.position.set((x0 + x1) / 2, F + 2.2, -1.74); add(sign);
        // разбитое стекло и опрокинутый стеллаж
        box(0.05, 0.9, 0.6, glass, x0 + 0.5, F + 1.45, -1.72).rotation.y = 0.3;
        const shelf = box(1.4, 0.04, 0.5, dark, 13.2, F + 0.12, -2.2); shelf.rotation.z = 0.15;
        for (let k = 0; k < 3; k++) box(0.04, 1.3, 0.5, dark, 12.5 + k * 0.7, F + 0.5, -2.35).rotation.z = 1.2 + k * 0.1;
        for (let i = 0; i < 18; i++) { const p = box(0.3, 0.012, 0.22, new THREE.MeshStandardMaterial({ color: [0x9a9786, 0xa88f6a, 0x6a7886][i % 3], roughness: 1 }), 11.4 + rnd() * 5, F + 0.01 + i * 0.001, -2 + rnd() * 2.3); p.rotation.y = rnd() * 6; }
        for (let i = 0; i < 26; i++) { const s = box(0.05 + rnd() * 0.18, 0.015, 0.05 + rnd() * 0.1, glass, 11 + rnd() * 5.5, F + 0.012, -1.5 + rnd() * 1.8); s.rotation.y = rnd() * 3; }
        const lamp = lights.fixture(13.7, F + 2.2, -2.2, 0xcfe8d8, false, 0, null); // мёртвая лампа киоска
        box(0.6, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: 0x2a2f2c }), 13.7, F + 2.3, -2.2);
    }

    // ---------- завал у двери С-04 и сама дверь ----------
    {
        const door = new THREE.Group();
        const frame = new THREE.MeshStandardMaterial({ color: 0x2a3033, roughness: 0.6, metalness: 0.8 });
        const leaf = new THREE.MeshStandardMaterial({ color: 0x525b5d, roughness: 0.55, metalness: 0.75, map: steelMat.map, normalMap: steelMat.normalMap });
        door.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.9, 0.18), frame));
        const lf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.7, 0.12), leaf); lf.position.z = 0.1; door.add(lf);
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: 0x6a5a40, roughness: 0.6, metalness: 0.7 }));
        bolt.position.set(0.55, -0.05, 0.2); bolt.rotation.z = 0.12; door.add(bolt);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.28), signMaterial(['С-04'], { w: 256, h: 96, bg: '#2a2f30', seed: 33 }));
        plate.position.set(0, 1.05, 0.17); door.add(plate);
        const dent = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), decalMaterial((g, w, h) => { grime(g, w, h, mkRnd(8), 0); g.fillStyle = 'rgba(0,0,0,0.0)'; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(w * 0.6, h * 0.5, 0, w * 0.6, h * 0.5, w * 0.3); gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 128, 128));
        dent.position.set(0.2, -0.3, 0.17); door.add(dent);
        door.position.set(31.5, F + 1.45, -3.08);
        add(door);
        // завал: перевёрнутые скамьи и обломки рекламного короба
        const pile = new THREE.Group();
        for (let i = 0; i < 6; i++) {
            const b = new THREE.Group();
            b.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.45), wood));
            [-0.8, 0.8].forEach((dx) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.4), dark); l.position.set(dx, -0.25, 0); b.add(l); });
            b.position.set(29.3 + rnd() * 1.6, F + 0.25 + rnd() * 0.55, -0.5 + rnd() * 1.4);
            b.rotation.set(rnd() * 0.8, rnd() * 3, 0.3 + rnd() * 2.4);
            b.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
            pile.add(b);
        }
        const adWreck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.12), dark);
        adWreck.position.set(30.4, F + 0.55, 0.45); adWreck.rotation.set(0.2, 0.3, 0.5);
        pile.add(adWreck);
        add(pile);
    }

    // ---------- вентиляционный люк: оторванная решётка у основания стены ----------
    {
        const grate = new THREE.Group();
        for (let i = 0; i < 6; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.03), dark); bar.position.x = -0.3 + i * 0.14; grate.add(bar); }
        [-0.4, 0.4].forEach((dy) => { const h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.04), dark); h.position.y = dy; grate.add(h); });
        grate.position.set(33.7, F + 0.5, 0.2); grate.rotation.set(0.1, 0.6, 0.3);
        add(grate);
        const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.3), signMaterial(['ВЕНТ. КАНАЛ В-4'], { w: 512, h: 128, bg: '#c9a71b', fg: '#1b1a12', seed: 35 }));
        tag.position.set(33.0, F + 1.05, -3.1); add(tag);
        // острые обломки стекла и мусор на платформе
    }
    // стёкла и бумага по всей платформе: хрустит под ногами
    for (let i = 0; i < 150; i++) {
        const s = box(0.04 + rnd() * 0.16, 0.012, 0.04 + rnd() * 0.1, glass, -8 + rnd() * 43, F + 0.012, -2.2 + rnd() * 3.0);
        s.rotation.y = rnd() * 3; s.castShadow = false;
    }
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x050c0f, roughness: 0.03, metalness: 0.45, transparent: true, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    [[-3.0, -0.2, 1.4], [6.0, 0.3, 1.0], [16.0, -0.4, 1.8], [23.0, 0.2, 1.2], [30.5, -0.5, 1.5]].forEach(([x, z, r]) => {
        const p = new THREE.Mesh(new THREE.CircleGeometry(r, 28), puddleMat);
        p.rotation.x = -Math.PI / 2; p.scale.set(1.5, 1, 0.55); p.position.set(x, F + 0.014, z); add(p);
    });
    // жёлтая линия и край платформы
    box(44, 0.012, 0.28, new THREE.MeshStandardMaterial({ color: 0x6f6218, roughness: 0.9 }), 13, F + 0.006, EDGE - 0.3);
    box(44, 0.1, 0.12, new THREE.MeshStandardMaterial({ color: 0x5d5c57, roughness: 0.9 }), 13, F + 0.05, EDGE - 0.05);

    // ================= ЗОНА 2: технический мостик =================
    const B = ZONES.bridge;
    {
        const deckY = B.deckY;
        const plate = new THREE.MeshStandardMaterial({ color: 0x5a5651, roughness: 0.8, metalness: 0.45, map: steelMat.map, normalMap: steelMat.normalMap });
        box(B.deckR - B.deckL, 0.18, 4.2, plate, (B.deckL + B.deckR) / 2, deckY - 0.09, -0.8);
        box(B.deckR - B.deckL, 0.3, 0.14, dark, (B.deckL + B.deckR) / 2, deckY - 0.3, 1.22);   // продольные балки
        box(B.deckR - B.deckL, 0.3, 0.14, dark, (B.deckL + B.deckR) / 2, deckY - 0.3, -2.8);
        for (let x = B.deckL + 0.6; x < B.deckR; x += 1.0) box(0.08, 0.26, 4.1, dark, x, deckY - 0.3, -0.8); // поперечные
        // просевшие доски на скрипящем участке
        for (let x = 25.0; x < 29.0; x += 0.5) { const p = box(0.46, 0.05, 1.8, woodDark, x + 0.25, deckY + 0.01, 0.2); p.rotation.z = (rnd() - 0.5) * 0.06; p.position.y -= 0.02 + rnd() * 0.04; }
        // перила: местами выломаны
        for (let x = B.deckL + 0.5; x < B.deckR; x += 1.5) {
            if (x > 26 && x < 28.5) continue;
            box(0.05, 1.05, 0.05, dark, x, deckY + 0.52, 1.2);
        }
        tube(0.03, 3.8, dark, 24.0, deckY + 1.05, 1.2, 'x'); tube(0.03, 4.0, dark, 31.8, deckY + 1.0, 1.2, 'x');
        const fallen = tube(0.03, 2.4, dark, 27.5, deckY + 0.3, 1.5, 'x'); fallen.rotation.z = 0.3;
        // пилоны и подкосы
        [[22.0, 0.3], [33.5, 0.3]].forEach(([x, z]) => {
            box(0.6, B.deckY - F - 0.3, 0.7, concreteMat, x, F + (B.deckY - F - 0.3) / 2, z);
        });
        for (let i = 0; i < 3; i++) {
            const s = tube(0.04, 3.5, dark, 25.0 + i * 3.4, deckY - 1.5, 1.2, 'y');
            s.rotation.z = i % 2 ? 0.6 : -0.6;
        }
        // лестница, прикрученная к пилону: нижние перекладины вырваны
        const ladX = 22.0, ladZ = 0.74;
        [-0.2, 0.2].forEach((dx) => tube(0.025, B.deckY - F + 0.9, dark, ladX + dx, F + (B.deckY - F + 0.9) / 2 - 0.1, ladZ, 'y'));
        for (let y = F + 1.55; y < B.deckY + 0.7; y += 0.32) tube(0.018, 0.4, dark, ladX, y, ladZ, 'x');
        for (let k = 0; k < 3; k++) { const r = tube(0.018, 0.4, dark, ladX + 0.1 * k, F + 0.3 + k * 0.1, ladZ + 0.3 + k * 0.1, 'x'); r.rotation.set(rnd(), rnd(), rnd()); } // вырванные ступени на полу
        // доска-пандус с набитыми планками
        const slope = Math.atan2(B.rise * B.rampN, B.rampStep * B.rampN);
        const plank = box(7.2, 0.09, 1.1, wood, B.rampX + 3.25, F + 1.27, 0.0);
        plank.rotation.z = slope;
        for (let i = 0; i < B.rampN; i++) {
            const x = B.rampX + (i + 0.5) * B.rampStep;
            const y = F + B.rise * (i + 0.5) + 0.01;
            const c = box(0.05, 0.05, 1.0, woodDark, x, y + 0.05, 0.0);
            c.rotation.z = slope;
        }
        // шкаф диспетчера с приоткрытой дверцей; под ним блестит компонент №2
        const cab = new THREE.MeshStandardMaterial({ color: 0x3b4a45, roughness: 0.7, metalness: 0.3, map: steelMat.map });
        box(1.2, 2.0, 0.55, cab, 31.0, deckY + 1.0, -2.45);
        const cd = box(0.6, 1.85, 0.05, cab, 30.0, deckY + 1.0, -1.95); cd.rotation.y = 1.05;
        box(0.9, 0.12, 0.5, dark, 31.0, deckY + 0.06, -2.45);
        // трубы по стене: булькает вода
        [1.2, 1.8].forEach((dy, i) => tube(0.12 - i * 0.02, B.deckR - B.deckL + 6, pipeMat, 27.5, deckY + dy + 0.6, -2.85, 'x'));
        // лампа над мостиком
        const bulb = lights.fixture(28.0, deckY + 2.3, -1.5, 0xffd9a0, true, 0.3, [3.2, 2.2]);
        const lb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), bulb); lb.position.set(28.0, deckY + 2.3, -1.5); add(lb);
        tube(0.012, 1.2, dark, 28.0, deckY + 2.95, -1.5, 'y');
    }

    // ================= ЗОНА 3: вентиляция «Горло» — стена-массив с вырезом =================
    {
        const zOut = EDGE, zIn = -3.2;
        const topY = F + 7.5, botY = C - 3.5;
        const H = 0.8; // видимая высота канала (коллизия 0.75)
        const X0 = VENT.x0 - 0.01;

        // нижняя кромка (пол): плоский участок и ступени вниз
        const lo = [[X0, F], [VENT.flatEnd, F]];
        for (let i = 0; i < VENT.n; i++) {
            const y = F - VENT.dy * (i + 1);
            const l = VENT.flatEnd + i * VENT.stepW;
            lo.push([l, F - VENT.dy * i], [l, y], [l + VENT.stepW, y]);
        }
        lo.push([VENT.x1, C]);
        // верхняя кромка (потолок) слева направо; в шахте-тупике уходит вверх
        const hi = [[X0, F + H], [VENT.shaftL, F + H], [VENT.shaftL, F + 2.7], [VENT.shaftR, F + 2.7], [VENT.shaftR, F + H]];
        for (let x = VENT.shaftR + 0.25; x < VENT.x1; x += 0.25) hi.push([x, ventFloorY(x - 0.001) + H]);
        hi.push([VENT.x1, C + H]);

        // стена состоит из двух частей: под каналом и над ним (канал открыт с обеих сторон)
        const lower = new THREE.Shape();
        lower.moveTo(X0, botY); lower.lineTo(VENT.x1, botY); lower.lineTo(VENT.x1, C);
        [...lo].reverse().forEach(([x, y]) => lower.lineTo(x, y));
        lower.lineTo(X0, botY);
        const upper = new THREE.Shape();
        upper.moveTo(hi[0][0], hi[0][1]);
        hi.forEach(([x, y]) => upper.lineTo(x, y));
        upper.lineTo(VENT.x1, topY); upper.lineTo(X0, topY); upper.lineTo(X0, F + H);
        const massMat = concreteMat.clone(); massMat.color.set(0x6d7471);
        [lower, upper].forEach((sh) => {
            const geo = new THREE.ExtrudeGeometry(sh, { depth: zOut - zIn, bevelEnabled: false, curveSegments: 4 });
            const pos = geo.attributes.position, uv = geo.attributes.uv;
            for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.3, pos.getY(i) * 0.3);
            const mass = new THREE.Mesh(geo, massMat);
            mass.position.z = zIn;
            mass.castShadow = true; mass.receiveShadow = true;
            add(mass);
        });
        const topPts = hi.slice(5).reverse().map(([x, y]) => [x, y]); // от x1 к шахте (для задника)

        // оцинковка: корродированная, с заклёпками и потёками
        function zinc() {
            const [c, g] = canvas(512, 256);
            const r = mkRnd(14);
            g.fillStyle = '#7c868a'; g.fillRect(0, 0, 512, 256);
            for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 4, 0, 3, 256); }
            for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(40,40,38,0.7)'; g.beginPath(); g.arc(8 + (i % 9) * 64 + 4, 20 + Math.floor(i / 9) * 110, 3, 0, 6.283); g.fill(); }
            for (let i = 0; i < 70; i++) { const gr = g.createRadialGradient(r() * 512, r() * 256, 0, r() * 512, r() * 256, 40); }
            for (let i = 0; i < 45; i++) { const x = r() * 512, y = r() * 220, l = 20 + r() * 80; const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(110,62,30,0.55)'); gr.addColorStop(1, 'rgba(110,62,30,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 5, l); }
            for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '20,20,20' : '190,200,200'},${0.05 + r() * 0.08})`; g.fillRect(r() * 512, r() * 256, 1 + r() * 4, 1 + r() * 4); }
            const t = toTex(c, true);
            return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.65, side: THREE.DoubleSide });
        }
        const zn = zinc();
        // задник канала
        const shape = new THREE.Shape();
        lo.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
        [...hi].reverse().forEach(([x, y]) => shape.lineTo(x, y));
        const back = new THREE.Mesh(new THREE.ShapeGeometry(shape), zn);
        const bp = back.geometry.attributes.position, bu = back.geometry.attributes.uv;
        for (let i = 0; i < bp.count; i++) bu.setXY(i, bp.getX(i) * 0.5, bp.getY(i) * 0.5);
        back.position.z = -0.7;
        add(back);
        // пол и потолок канала: листы оцинковки по уступам
        box(VENT.flatEnd - VENT.x0, 0.04, 1.69, zn, (VENT.x0 + VENT.flatEnd) / 2, F + 0.02, 0.155);
        for (let i = 0; i < VENT.n; i++) {
            const l = VENT.flatEnd + i * VENT.stepW, y = F - VENT.dy * (i + 1);
            box(VENT.stepW - 0.02, 0.04, 1.69, zn, l + VENT.stepW / 2 + 0.01, y + 0.02, 0.155);
            box(0.03, VENT.dy, 1.69, zn, l + 0.03, y + VENT.dy / 2, 0.155);
            box(VENT.stepW - 0.02, 0.04, 1.69, zn, l + VENT.stepW / 2 + 0.01, y + H - 0.02, 0.155);
        }
        box(VENT.x1 - VENT.slopeEnd, 0.04, 1.69, zn, (VENT.slopeEnd + VENT.x1) / 2, C + 0.02, 0.155);
        box(VENT.x1 - VENT.slopeEnd, 0.04, 1.69, zn, (VENT.slopeEnd + VENT.x1) / 2, C + H - 0.02, 0.155);
        box(VENT.shaftL - VENT.x0, 0.04, 1.69, zn, (VENT.x0 + VENT.shaftL) / 2, F + H - 0.02, 0.155);
        box(VENT.flatEnd - VENT.shaftR, 0.04, 1.69, zn, (VENT.shaftR + VENT.flatEnd) / 2, F + H - 0.02, 0.155);
        // передняя рама канала: полки по полу/потолку и рёбра жёсткости — чтобы читался как воздуховод
        const fr = new THREE.MeshStandardMaterial({ color: 0x2c3033, roughness: 0.55, metalness: 0.8 });
        const lip = (x, y, w, h) => box(w, h, 0.1, fr, x, y, -0.4);
        lip((VENT.x0 + VENT.flatEnd) / 2, F + 0.03, VENT.flatEnd - VENT.x0, 0.07);
        for (let i = 0; i < VENT.n; i++) {
            const l = VENT.flatEnd + i * VENT.stepW, y = F - VENT.dy * (i + 1);
            lip(l + VENT.stepW / 2, y + 0.03, VENT.stepW, 0.07);
            lip(l + VENT.stepW / 2, y + H + 0.03, VENT.stepW, 0.07);
        }
        lip((VENT.slopeEnd + VENT.x1) / 2, C + 0.03, VENT.x1 - VENT.slopeEnd, 0.07);
        lip((VENT.slopeEnd + VENT.x1) / 2, C + H + 0.03, VENT.x1 - VENT.slopeEnd, 0.07);
        lip((VENT.x0 + VENT.shaftL) / 2, F + H + 0.03, VENT.shaftL - VENT.x0, 0.07);
        lip((VENT.shaftR + VENT.flatEnd) / 2, F + H + 0.03, VENT.flatEnd - VENT.shaftR, 0.07);
        [VENT.x0 + 0.1, 38.5, 40.2, 44.0, 46.0, 48.2, 51.2, 54.2, 57.2, VENT.x1 - 0.1].forEach((x) => {
            const f = ventFloorY(x + 0.01);
            box(0.08, H, 0.1, fr, x, f + H / 2, -0.4);
        });
        // шахта-тупик: заклинившая заслонка, старая каска, сквозняк
        box(VENT.shaftR - VENT.shaftL, 0.05, 1.5, dark, (VENT.shaftL + VENT.shaftR) / 2, F + 2.7, 0.2).rotation.z = 0.12;
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb8892a, roughness: 0.6, metalness: 0.2 }));
        helmet.position.set(42.0, F + 0.88, -0.1); add(helmet);
        const draft = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.9), new THREE.MeshBasicMaterial({ color: 0x9fc0d8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        draft.position.set(42.0, F + 2.15, -0.55); add(draft);
        anim.push((t) => { draft.material.opacity = 0.3 + Math.sin(t * 2.2) * 0.15; });
        // болтающаяся ржавая заслонка в шахте
        const damper = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.9), dark); damper.position.set(42.0, F + 2.2, 0.0); damper.rotation.z = 0.5; add(damper);
        // скопления пыли, холодный свет в канале
        const ventLamp = lights.fixture(45.5, F + 0.55, -0.2, 0x9ec6d8, true, 0, [1.4, 0.7]);
        const vb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.05), ventLamp); vb.position.set(45.5, F + 0.74, -0.2); add(vb);

        // лицо массива: ржавые трубы, кабели, табличка
        pipeRun(VENT.x0, 64, F + 2.1, 1.08, 0.2);
        pipeRun(VENT.x0, 64, F + 3.3, 1.08, 0.13);
        [38.0, 50.0, 58.0].forEach((x) => { tube(0.15, 8, pipeMat, x, F + 2.8, 1.1, 'y'); for (let y = F + 0.4; y < F + 6.4; y += 1.5) tube(0.19, 0.12, pipeMat, x, y, 1.1, 'y'); });
        const warn = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), signMaterial(['ОПАСНО', 'ВОЗДУШНЫЙ КАНАЛ'], { w: 512, h: 160, bg: '#c9a71b', fg: '#1b1a12', seed: 36 }));
        warn.position.set(37.8, F + 1.3, 1.07); add(warn);
        // обвал на путях в конце ветки
        // тоннель на путях обрушен: низкий завал на конце рельсов (высокие объекты на переднем плане закрывают героя)
        const TOP = F - 1.45; // верх балласта путей
        const cnt = 220;
        const heap = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), cnt);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
        for (let i = 0; i < cnt; i++) {
            const x = 61 + rnd() * 4.8;
            const prof = 0.3;
            const s = 0.1 + rnd() * 0.22;
            e.set(rnd() * 6, rnd() * 6, rnd() * 6); q.setFromEuler(e);
            m4.compose(new THREE.Vector3(x, TOP + s * 0.4 + rnd() * prof, 4.6 + rnd() * 1.8), q, new THREE.Vector3(s * 1.3, s * 0.8, s));
            heap.setMatrixAt(i, m4);
            const g = 0.07 + rnd() * 0.1; heap.setColorAt(i, col.setRGB(g, g, g * 0.95));
        }
        add(heap);
    }

    return { update(px, t) { anim.forEach((f) => f(t)); } };
}
