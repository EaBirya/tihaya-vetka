import * as THREE from 'three';

// Общие процедурные текстуры и материалы: плитка, знаки, декали, свечение.

export const mkRnd = (seed) => { let s = Math.abs(seed) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
}

export function toTex(c, repeat = false) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

// Грязь только поверх уже нарисованных пикселей (source-atop), не закрашивая дыры
export function grime(g, w, h, rnd, amount) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < amount; i++) {
        const x = rnd() * w, y = rnd() * h, r = 3 + rnd() * 26;
        g.fillStyle = `rgba(${rnd() > 0.5 ? '25,18,10' : '10,12,10'},${0.05 + rnd() * 0.16})`;
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    }
    for (let i = 0; i < amount / 6; i++) {
        const x = rnd() * w, y = rnd() * h * 0.8, l = 15 + rnd() * 70;
        const gr = g.createLinearGradient(0, y, 0, y + l);
        gr.addColorStop(0, 'rgba(60,40,20,0.28)'); gr.addColorStop(1, 'rgba(60,40,20,0)');
        g.fillStyle = gr; g.fillRect(x, y, 1 + rnd() * 3, l);
    }
    g.restore();
}

export function tileTexture() {
    const [c, g] = canvas(512, 256);
    const rnd = mkRnd(5);
    g.fillStyle = '#1c1d19'; g.fillRect(0, 0, 512, 256);
    const tw = 64, th = 32;
    for (let r = 0; r < 8; r++) {
        for (let q = 0; q < 8; q++) {
            const x = q * tw, y = r * th;
            if (rnd() < 0.035) { g.clearRect(x, y, tw, th); continue; } // осыпавшаяся плитка
            const v = 168 + rnd() * 22;
            g.fillStyle = `rgb(${v + 12},${v + 10},${v - 6})`;
            g.fillRect(x + 2, y + 2, tw - 4, th - 4);
            const gl = g.createLinearGradient(x, y, x, y + th);
            gl.addColorStop(0, 'rgba(255,255,255,0.18)'); gl.addColorStop(1, 'rgba(0,0,0,0.12)');
            g.fillStyle = gl; g.fillRect(x + 2, y + 2, tw - 4, th - 4);
            if (rnd() < 0.08) { // трещина
                g.strokeStyle = 'rgba(30,25,20,0.7)'; g.lineWidth = 1; g.beginPath();
                g.moveTo(x + rnd() * tw, y + 2); g.lineTo(x + rnd() * tw, y + th - 2); g.stroke();
            }
        }
    }
    grime(g, 512, 256, rnd, 170);
    return toTex(c, true);
}

export function signMaterial(lines, o = {}) {
    const w = o.w || 1024, h = o.h || 256;
    const [c, g] = canvas(w, h);
    const rnd = mkRnd(o.seed || 3);
    g.fillStyle = o.bg || '#17372f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = o.fg || '#efece0'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = o.fg || '#efece0'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((t, i) => {
        const size = (n === 1 ? 0.5 : 0.34) * h;
        g.font = `bold ${size}px Arial, Helvetica, sans-serif`;
        let fs = size;
        while (g.measureText(t).width > w - 90 && fs > 20) { fs -= 4; g.font = `bold ${fs}px Arial, Helvetica, sans-serif`; }
        g.fillText(t, w / 2, (h * (i + 1)) / (n + 1) + (i ? 6 : -2));
    });
    grime(g, w, h, rnd, 160);
    // выцветание и царапины
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, h - 18, w, 18);
    const t = toTex(c);
    return new THREE.MeshStandardMaterial({
        map: t, emissiveMap: t, emissive: new THREE.Color(0x777777),
        roughness: 0.55, metalness: 0.1
    });
}

export function decalMaterial(draw, w = 512, h = 256) {
    const [c, g] = canvas(w, h);
    draw(g, w, h);
    return new THREE.MeshStandardMaterial({
        map: toTex(c), transparent: true, roughness: 0.9, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false
    });
}

// clone() у CanvasTexture теряет канвас (WebGL-предупреждения), поэтому копию строим заново
export function cloneCanvasTex(t, rx, ry) {
    const n = new THREE.CanvasTexture(t.image);
    n.wrapS = n.wrapT = THREE.RepeatWrapping;
    n.colorSpace = t.colorSpace;
    n.anisotropy = 4;
    n.repeat.set(rx, ry);
    return n;
}

export function glowMaterial() {
    const [c, g] = canvas(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,235,0.9)'); gr.addColorStop(0.4, 'rgba(190,225,205,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: toTex(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
}


// Общий менеджер света: много «ламп» рисуются эмиссивом, а реально светят три ближайшие к игроку.
export function makeLights(scene, parent) {
    const glow = glowMaterial();
    const rnd = mkRnd(123);
    const fixtures = [];
    const pool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xcfe8d8, 0, 11, 1.6); scene.add(l); return l; });
    // on: горит ли; flickerP: вероятность мигания; size: размер ореола
    function fixture(x, y, z, color, on = true, flickerP = 0.3, size = [3.0, 2.0]) {
        const mat = new THREE.MeshBasicMaterial({ color: on ? color : 0x2a2f2c });
        let halo = null;
        if (on && size) {
            halo = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), glow.clone());
            halo.material.color.set(color);
            halo.position.set(x, y - 0.1, z + 0.12);
            parent.add(halo);
        }
        fixtures.push({ x, y, z, on, flicker: on && rnd() < flickerP, mat, halo, phase: rnd() * 50, color: new THREE.Color(color) });
        return mat;
    }
    const fl = (f, t) => (f.flicker ? (Math.sin(t * 31 + f.phase) * Math.sin(t * 7.3 + f.phase) > 0.55 ? 0.15 : 1) : 1);
    function update(px, t) {
        const near = fixtures.filter((f) => f.on).sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
        pool.forEach((l, i) => {
            const f = near[i];
            if (!f) { l.intensity = 0; return; }
            l.position.set(f.x, f.y, f.z + 0.6);
            l.color.copy(f.color);
            l.intensity = 6.5 * fl(f, t);
        });
        for (const f of fixtures) {
            if (!f.on) continue;
            const k = fl(f, t);
            f.mat.color.copy(f.color).multiplyScalar(0.9 * k + 0.1);
            if (f.halo) f.halo.material.opacity = 0.45 * k;
        }
    }
    return { fixture, update };
}
