import * as THREE from 'three';
import { Player } from './player.js';
import { createLevel } from './level.js';
import { AudioManager } from './sound.js';
import { startLockpick, sfx } from './lockpick.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// --- МЕНЕДЖЕР ЗАГРУЗКИ ---
const loadingScreen = document.getElementById('loading-screen');
const loadingProgress = document.getElementById('loading-progress');

const loadingManager = new THREE.LoadingManager();

loadingManager.onProgress = (url, itemsLoaded, itemsTotal) => {
    const progress = Math.round((itemsLoaded / itemsTotal) * 100);
    if (loadingProgress) {
        loadingProgress.innerText = `${progress}%`;
    }
};

loadingManager.onLoad = () => {
    if (loadingScreen) {
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
            loadingScreen.style.display = 'none';
        }, 600);
    }
};

// ==========================================
// 1. СЦЕНА, КАМЕРА И РЕНДЕРЕР
// ==========================================
const scene = new THREE.Scene();
const bgColor = new THREE.Color(0x0b1214);
scene.background = bgColor;
scene.fog = new THREE.Fog(bgColor, 22, 72);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 150);
camera.position.set(-6, 2.4, 10.2);

const cameraTarget = new THREE.Vector3(-4, 1.6, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.55;
document.body.appendChild(renderer.domElement);

// Постобработка: свечение света, виньетка, зерно (OutputPass применяет tone mapping)
const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 4 })
);
composer.addPass(new RenderPass(scene, camera));
// NaN/inf в HDR-буфере размазываются bloom'ом в чёрные мерцающие квадраты — вычищаем до bloom
composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
            gl_FragColor = vec4(min(c.rgb, vec3(30.0)), c.a);
        }`
}));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.6, 0.85);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            float v = smoothstep(0.95, 0.25, distance(vUv, vec2(0.5)));
            c.rgb *= mix(0.45, 1.0, v);
            c.rgb += (h(vUv * 800.0 + uTime) - 0.5) * 0.035;
            gl_FragColor = c;
        }`
}));
const grainPass = composer.passes[composer.passes.length - 1];

// Инициализация звука
const audio = new AudioManager(camera);

// ==========================================
// 2. ОСВЕЩЕНИЕ ОКРУЖЕНИЯ
// ==========================================
const hemiLight = new THREE.HemisphereLight(0x9aaaa8, 0x2a302e, 1.9);
hemiLight.position.set(0, 30, 0);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0x56625f, 1.3);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xa9c4c0, 1.3);
keyLight.position.set(10, 20, 15);
keyLight.castShadow = true;
keyLight.shadow.mapSize.width = 2048;
keyLight.shadow.mapSize.height = 2048;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

// 3. Создаем уровень и героя
const level = createLevel(scene);
const player = new Player(scene, loadingManager);

// UI элементы
const promptUI = document.getElementById('interact-prompt');
const lootUI = document.getElementById('loot-count');
const victoryUI = document.getElementById('victory-screen');
const fadeOverlay = document.getElementById('fadeOverlay');

// Отладка для автотестов: открывать игру как index.html?debug
if (location.search.includes('debug')) window.__g = { player, level, camera, scene, renderer, get clock() { return clock; }, cameraTarget, step: () => animate(), startGame: () => $('btn-start').onclick() };

let collectedCount = 0;
const clock = new THREE.Clock();

// Переменные для звукового тайминга
let lastStepTime = 0;
let lastCreak = 0;
let wasGrounded = true;

// Состояния взаимодействия
const opening = [];
let toolReady = false;
let msg = '', msgTimer = 0;
const say = (t) => { msg = t; msgTimer = 2.2; };
const nearDoor = (d, r = 2.0) => Math.abs(player.mesh.position.x - d.x) < r && Math.abs(player.mesh.position.y - d.y) < 1.5;
function openDoor(d) {
    d.open = true;
    d.ledMat.color.setHex(0x00ff66); d.light.color.setHex(0x00ff66);
    const i = level.solids.indexOf(d.collider);
    if (i !== -1) level.solids.splice(i, 1);
    opening.push(d);
    audio.playDoorUnlock();
}

const pickupState = {
    active: false,
    timer: 0,
    item: null,
    grabbed: false
};

// ==========================================
// АТМОСФЕРА: АККУРАТНАЯ МЕЛКАЯ ПЫЛЬ В ВОЗДУХЕ
// ==========================================
function createParticleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.35, 'rgba(180, 215, 245, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
}

const DUST_COUNT = 220;
const dustGeo = new THREE.BufferGeometry();
const dustPositions = new Float32Array(DUST_COUNT * 3);
const dustSeeds = new Float32Array(DUST_COUNT * 3);

for (let i = 0; i < DUST_COUNT; i++) {
    dustPositions[i * 3 + 0] = (Math.random() - 0.5) * 30;
    dustPositions[i * 3 + 1] = Math.random() * 8.0;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 3.5;

    dustSeeds[i * 3 + 0] = Math.random() * 100;
    dustSeeds[i * 3 + 1] = Math.random() * 100;
    dustSeeds[i * 3 + 2] = 0.4 + Math.random() * 0.6;
}

dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));

const dustMat = new THREE.PointsMaterial({
    size: 0.055,
    map: createParticleTexture(),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const dustParticles = new THREE.Points(dustGeo, dustMat);
dustParticles.frustumCulled = false;
scene.add(dustParticles);


// ==========================================
// ГЛАВНОЕ МЕНЮ: герой лицом к камере, оглядывается; игра на паузе до старта
// ==========================================
let inMenu = true;
const menuEl = document.getElementById('menu');
const hudEl = document.getElementById('ui');
if (hudEl) hudEl.style.visibility = 'hidden';
const cfg = Object.assign({ master: 80, music: 40, bloom: true, cam: 10.2 }, JSON.parse(localStorage.getItem('tb-settings') || '{}'));
function applySettings() {
    audio.listener.setMasterVolume(cfg.master / 100);
    audio.musicVol = cfg.music / 100;
    if (audio.ambientSound.isPlaying) audio.ambientSound.setVolume(audio.musicVol);
    bloomPass.enabled = cfg.bloom;
    $('set-cam').value = cfg.cam;
    localStorage.setItem('tb-settings', JSON.stringify(cfg));
}
const $ = (id) => document.getElementById(id);
$('set-cam').oninput = (e) => { cfg.cam = +e.target.value; applySettings(); };
$('set-master').value = cfg.master; $('set-music').value = cfg.music; $('set-bloom').checked = cfg.bloom;
$('set-master').oninput = (e) => { cfg.master = +e.target.value; applySettings(); };
$('set-music').oninput = (e) => { cfg.music = +e.target.value; applySettings(); };
$('set-bloom').onchange = (e) => { cfg.bloom = e.target.checked; applySettings(); };
const showSettings = (on) => { $('menu-main').style.display = on ? 'none' : 'block'; $('menu-settings').style.display = on ? 'block' : 'none'; };
$('btn-settings').onclick = () => showSettings(true);
$('btn-back').onclick = () => showSettings(false);
$('btn-start').onclick = () => {
    inMenu = false;
    player.keys = {};
    player.mesh.rotation.y = Math.PI / 2;
    menuEl.classList.add('hide');
    if (hudEl) hudEl.style.visibility = 'visible';
    clock.getDelta();
};
addEventListener('keydown', (e) => {
    if (inMenu && e.code === 'Escape') showSettings(false);
    if (!inMenu && (e.code === 'Minus' || e.code === 'NumpadSubtract')) zoomCam(1);   // отдалить
    if (!inMenu && (e.code === 'Equal' || e.code === 'NumpadAdd')) zoomCam(-1);       // приблизить
});
addEventListener('wheel', (e) => { if (!inMenu) zoomCam(Math.sign(e.deltaY)); }, { passive: true });
function zoomCam(d) { cfg.cam = Math.max(6, Math.min(16, +(cfg.cam + d * 0.6).toFixed(1))); applySettings(); }
applySettings();
const menuCam = new THREE.Vector3(-4.6, 1.35, 4.3), menuLook = new THREE.Vector3(-4.6, 1.2, 0);
function menuFrame(dt, t) {
    player.mesh.position.set(-6.0, 0.4, 0);
    player.mesh.rotation.y = 0; // лицом к камере
    if (player.mixer) player.mixer.update(dt);
    const hb = player.headBone;
    if (hb) { // голова медленно поворачивается влево-вправо с паузами
        const k = Math.sin(t * 0.55) * 1.1 + Math.sin(t * 1.3) * 0.15;
        hb.rotation.y += Math.max(-0.75, Math.min(0.75, k)) * 0.8;
        hb.rotation.x += Math.sin(t * 0.8) * 0.06;
    }
    camera.position.lerp(menuCam, Math.min(1, dt * 3));
    cameraTarget.lerp(menuLook, Math.min(1, dt * 3));
    camera.lookAt(cameraTarget.x, cameraTarget.y, 0);
    level.update(player.mesh.position.x, t);
    grainPass.uniforms.uTime.value = t % 100;
    render();
}

// ==========================================
// ИГРОВОЙ ЦИКЛ
// ==========================================
// Для съёмки трейлера (?debug): ручной шаг, хук камеры, пропуск отрисовки на подшагах
function render() {
    if (window.__camHook) window.__camHook();
    if (!window.__skipRender) composer.render();
}
function animate() {
    if (!window.__manual) requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (inMenu) { menuFrame(dt, clock.elapsedTime); return; }

    // Створки открываются плавно
    opening.forEach((d) => { d.pivot.rotation.y = THREE.MathUtils.lerp(d.pivot.rotation.y, Math.PI / 2, dt * 3); });

    // ФИНАЛ: толкаем створку, идём на «Солнечную», затемнение
    if (player.isFinished) {
        player.finishTimer += dt;
        if (player.mixer) player.mixer.update(dt);

        if (player.finishPhase === 1) {
            if (player.finishTimer > 1.1) { player.finishPhase = 2; player.finishTimer = 0; }
        } else if (player.finishPhase === 2) {
            player.mesh.rotation.y = THREE.MathUtils.lerp(player.mesh.rotation.y, Math.PI / 2, dt * 10.0);
            player.fadeToAction('walk', 0.15);
            if (player.actions['walk']) player.actions['walk'].paused = false;
            player.mesh.position.x += 3.2 * dt;
            const now = performance.now();
            if (now - lastStepTime > 340) { audio.playFootstep(); lastStepTime = now; }
            if (player.mesh.position.x >= level.walkTo) { player.finishPhase = 4; player.finishTimer = 0; player.fadeToAction('idle', 0.3); }
        } else if (player.finishPhase === 4 && player.finishTimer > 1.5 && fadeOverlay) {
            fadeOverlay.style.pointerEvents = 'auto';
            fadeOverlay.style.opacity = '1';
        }

        camera.position.x += (player.mesh.position.x - camera.position.x + 2.0) * (dt * 3.5);
        camera.position.y += (player.mesh.position.y + 2.2 - camera.position.y) * (dt * 3.5);
        cameraTarget.x += (player.mesh.position.x + 1.2 - cameraTarget.x) * (dt * 4.0);
        cameraTarget.y += (player.mesh.position.y + 1.2 - cameraTarget.y) * (dt * 4.0);
        camera.lookAt(cameraTarget.x, cameraTarget.y, 0);

        grainPass.uniforms.uTime.value = clock.elapsedTime % 100;
        render();
        return;
    }

    // ПОДБОР ПРЕДМЕТА
    if (pickupState.active) {
        pickupState.timer += dt;
        player.isInteracting = true;

        if (pickupState.timer > 0.65 && !pickupState.grabbed && pickupState.item) {
            pickupState.grabbed = true;
            pickupState.item.collected = true;
            scene.remove(pickupState.item.mesh);
            collectedCount++;
            if (lootUI) lootUI.innerText = `${collectedCount} / 3`;
        }

        if (pickupState.timer > 1.35) {
            pickupState.active = false;
            pickupState.item = null;
            player.isInteracting = false;
            player.fadeToAction(player.isCrouching ? 'crouch' : (player.isLying ? 'crawl' : 'idle'), 0.2);
        }
    }

    // Обновление физики персонажа
    player.update(dt, level.solids, level.crates);
    level.update(player.mesh.position.x, clock.elapsedTime);

    // ==========================================
    // ЗВУКОВОЕ СОПРОВОЖДЕНИЕ ПЕРЕДВИЖЕНИЯ
    // ==========================================
    const now = performance.now();
    const isMoving = Math.abs(player.velX || 0) > 0.4;

    // 1. Шаги по бетону
    if (player.isGrounded && isMoving && now - lastStepTime > 340) {
        audio.playFootstep();
        lastStepTime = now;
    }

    // 2. Прыжок
    if (player.justJumped) {
        audio.playJump();
        player.justJumped = false;
    }

    // 3. Приземление на поверхность
    if (!wasGrounded && player.isGrounded) {
        audio.playLand();
    }
    wasGrounded = player.isGrounded;

    // Падение в кислоту
    if (player.mesh.position.y < -2.2) {
        player.respawn();
    }

    // Физика ящиков
    if (level.crates) {
        level.crates.forEach((c) => {
            let crateGround = -10;

            level.solids.forEach((s) => {
                const overX = (c.x + c.w / 2 > s.left + 0.05) && (c.x - c.w / 2 < s.right - 0.05);
                if (overX) {
                    if (c.y - c.h / 2 >= s.top - 0.35) {
                        crateGround = Math.max(crateGround, s.top);
                    }
                }
            });

            if (c.y - c.h / 2 > crateGround) {
                c.velY = (c.velY || 0) + player.gravity * dt;
                c.y += c.velY * dt;

                if (c.y - c.h / 2 <= crateGround) {
                    c.y = crateGround + c.h / 2;
                    c.velY = 0;
                }
            } else {
                c.y = crateGround + c.h / 2;
                c.velY = 0;
            }

            if (c.y < -1.8) {
                c.x = c.startX;
                c.y = c.startY;
                c.velY = 0;
            }

            if (c.mesh) {
                c.mesh.position.set(c.x, c.y, 0);
            }
        });
    }

    // Поиск ближайшего лута
    let nearLoot = null;
    if (level.lootItems) {
        level.lootItems.forEach((item) => {
            if (!item.collected && item.mesh) {
                item.mesh.rotation.y += dt * 2.0;
                const dist = Math.hypot(player.mesh.position.x - item.x, (player.mesh.position.y + player.h / 2) - item.y);
                if (dist < 2.2) nearLoot = item;
            }
        });
    }

    // Скрип прогибающихся досок моста: замедляет
    const cr = level.creak, px = player.mesh.position;
    const onCreak = px.x > cr.x0 && px.x < cr.x1 && px.y > cr.minY;
    player.maxSpeed = onCreak ? 2.9 : 5.8;
    if (onCreak && player.isGrounded && Math.abs(player.velX || 0) > 0.4 && now - lastCreak > 700) { sfx('creak'); lastCreak = now; }

    // Взаимодействие [E]
    if (promptUI && !pickupState.active && !player.isInteracting) {
        let text = '', act = null;
        const D = level.doors;
        if (nearLoot) {
            text = `[ E ] Подобрать: ${nearLoot.name}`;
            act = () => {
                if (player.isCrouching || player.isLying) {
                    nearLoot.collected = true; scene.remove(nearLoot.mesh);
                    collectedCount++; if (lootUI) lootUI.innerText = `${collectedCount} / 3`;
                } else {
                    pickupState.active = true; pickupState.timer = 0; pickupState.item = nearLoot; pickupState.grabbed = false;
                    const dir = nearLoot.x >= px.x ? Math.PI / 2 : -Math.PI / 2;
                    player.targetRotationY = dir; player.mesh.rotation.y = dir;
                    player.fadeToAction('pickup', 0.12);
                }
            };
        } else if (Math.abs(px.x - level.c04.x) < 2.2 && Math.abs(px.y - level.c04.y) < 1.5) {
            text = '[ E ] Дёрнуть засов двери «С-04»';
            act = () => { sfx('scrape'); say('Засов заклинило намертво. Нужен другой путь.'); };
        } else if (Math.abs(px.x - level.bench.x) < 1.8 && Math.abs(px.y - level.bench.y) < 1.5) {
            if (toolReady) text = 'Отмычка собрана';
            else if (collectedCount >= 3) {
                text = '[ E ] Собрать отмычку (полоса + спица + масло)';
                act = () => { toolReady = true; sfx('ok'); say('Отмычка собрана. Замок №7 — в конце коллектора.'); if (lootUI) lootUI.innerText = 'отмычка готова'; };
            } else text = `Верстак. Нужны детали: ${collectedCount}/3`;
        } else if (!D.lock.open && nearDoor(D.lock)) {
            if (toolReady) {
                text = '[ E ] Взломать замок';
                act = () => {
                    player.isInteracting = true; player.fadeToAction('idle', 0.2);
                    startLockpick({ onDone: (ok) => { player.isInteracting = false; if (ok) openDoor(D.lock); else say('Не вышло. Можно попробовать снова.'); } });
                };
            } else text = 'Замок №7. Нужна отмычка.';
        } else if (D.lock.open && !D.bulkhead.open && nearDoor(D.bulkhead)) {
            text = '[ E ] Толкнуть створку';
            act = () => {
                openDoor(D.bulkhead); promptUI.style.display = 'none';
                player.isFinished = true; player.finishPhase = 1; player.finishTimer = 0;
                player.keys = {}; player.velX = 0; player.velY = 0;
            };
        }
        if (!text && msgTimer > 0) text = msg;
        promptUI.style.display = text ? 'block' : 'none';
        promptUI.innerText = text;
        if (act && player.keys['KeyE']) { player.keys['KeyE'] = false; act(); }
    }
    msgTimer -= dt;

    // Брейкданс [B]
    if (player.keys['KeyB']) {
        player.keys['KeyB'] = false;
        player.startDance();
    }

    // Чекпоинты
    level.checkpoints.forEach((c) => {
        if (px.x > c.x && player.spawnX < c.x) { player.spawnX = c.spawnX; player.spawnY = c.spawnY; }
    });

    // --- ПЛАВНАЯ НЕПРЕРЫВНАЯ ЦИРКУЛЯЦИЯ ПЫЛИ ВОКРУГ КАМЕРЫ ---
    const dPos = dustGeo.attributes.position.array;
    const t = clock.getElapsedTime();
    const camX = camera.position.x;
    const camY = camera.position.y - 1.0;

    const spanX = 26.0;
    const spanY = 9.0;

    for (let i = 0; i < DUST_COUNT; i++) {
        const i3 = i * 3;
        const seedX = dustSeeds[i3 + 0];
        const seedY = dustSeeds[i3 + 1];
        const speed = dustSeeds[i3 + 2];

        dPos[i3 + 0] += Math.sin(t * speed + seedX) * (0.28 * dt);
        dPos[i3 + 1] += Math.cos(t * speed + seedY) * (0.22 * dt);

        if (dPos[i3 + 0] < camX - spanX * 0.5) dPos[i3 + 0] += spanX;
        if (dPos[i3 + 0] > camX + spanX * 0.5) dPos[i3 + 0] -= spanX;

        if (dPos[i3 + 1] < camY - spanY * 0.5) dPos[i3 + 1] += spanY;
        if (dPos[i3 + 1] > camY + spanY * 0.5) dPos[i3 + 1] -= spanY;
    }
    dustGeo.attributes.position.needsUpdate = true;

    // Плавное следование камеры
    camera.position.z += (cfg.cam - camera.position.z) * (dt * 2.5);
    camera.position.x += (player.mesh.position.x - camera.position.x + 1.8) * (dt * 3.5);
    camera.position.y += (player.mesh.position.y + 1.8 - camera.position.y) * (dt * 3.5);

    const targetFocusX = player.mesh.position.x + 1.6;
    const targetFocusY = player.mesh.position.y + 0.9;
    cameraTarget.x += (targetFocusX - cameraTarget.x) * (dt * 4.5);
    cameraTarget.y += (targetFocusY - cameraTarget.y) * (dt * 4.5);

    camera.lookAt(cameraTarget.x, cameraTarget.y, 0);

    grainPass.uniforms.uTime.value = clock.elapsedTime % 100;
        render();
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

animate();