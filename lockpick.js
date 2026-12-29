// Мини-игра взлома «на слух и вибрацию»: ищи положение, где щелчки частят и экран дрожит, жми Пробел/E.
let ac;
export function sfx(kind) {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    const p = { click: [1800, 0.03, 'square', 0.05], scrape: [140, 0.25, 'sawtooth', 0.06], creak: [90, 0.5, 'sawtooth', 0.04], ok: [620, 0.25, 'triangle', 0.1], bad: [90, 0.5, 'square', 0.1] }[kind];
    o.type = p[2]; o.frequency.setValueAtTime(p[0], t);
    if (kind === 'creak') o.frequency.linearRampToValueAtTime(70 + Math.random() * 40, t + p[1]);
    g.gain.setValueAtTime(p[3], t); g.gain.exponentialRampToValueAtTime(0.0001, t + p[1]);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + p[1]);
}

export function startLockpick({ onDone }) {
    const PINS = 3;
    let pin = 0, stress = 0, m = 0, dir = 1, tick = 0, done = false, last = performance.now();
    const target = Array.from({ length: PINS }, () => 0.2 + Math.random() * 0.6);
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,.72);color:#cfd8d4;font:16px monospace;text-align:center';
    box.innerHTML = '<div>ЗАМОК №7 — на слух и вибрацию</div><div id="lp-bar" style="position:relative;width:420px;height:26px;margin:18px;background:#1a1f1e;border:1px solid #556"><div id="lp-m" style="position:absolute;top:0;width:4px;height:100%;background:#e8b83a"></div></div><div id="lp-i"></div><small>Пробел / E — нажать штифт · Esc — отмена<br>Чем чаще щелчки и сильнее дрожь — тем ближе. Не жми впустую: инструмент сломается.</small>';
    document.body.appendChild(box);
    const mk = box.querySelector('#lp-m'), info = box.querySelector('#lp-i'), bar = box.querySelector('#lp-bar');
    const finish = (ok) => { if (done) return; done = true; removeEventListener('keydown', key, true); box.remove(); onDone(ok); };
    function key(e) {
        if (done) return;
        if (e.code === 'Escape') { e.stopPropagation(); return finish(false); }
        if (e.code !== 'Space' && e.code !== 'KeyE') return;
        e.stopPropagation(); e.preventDefault();
        if (Math.abs(m - target[pin]) < 0.05) { sfx('ok'); if (++pin === PINS) finish(true); }
        else { sfx('scrape'); if (++stress >= 3) { sfx('bad'); stress = 0; pin = 0; info.textContent = 'Отмычка сломалась — начинай заново'; } }
    }
    addEventListener('keydown', key, true);
    (function loop(now) {
        if (done) return;
        const dt = Math.min((now - last) / 1000, 0.05); last = now;
        m += dir * dt * 0.45; if (m > 1 || m < 0) { dir = -dir; m = Math.max(0, Math.min(1, m)); }
        const near = Math.max(0, 1 - Math.abs(m - target[pin]) / 0.25);
        tick += dt * (2 + near * 22);
        if (tick >= 1) { tick = 0; sfx('click'); if (near > 0.5 && navigator.vibrate) navigator.vibrate(15); }
        mk.style.left = `${m * 100}%`;
        bar.style.transform = `translate(${(Math.random() - 0.5) * near * 8}px,${(Math.random() - 0.5) * near * 8}px)`;
        if (!info.textContent.startsWith('Отмычка')) info.textContent = `Штифт ${pin + 1}/${PINS} · напряжение ${'■'.repeat(stress)}${'□'.repeat(3 - stress)}`;
        requestAnimationFrame(loop);
    })(performance.now());
}
