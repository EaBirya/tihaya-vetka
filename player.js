import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { checkWallCollision } from './physics.js';

export class Player {
    constructor(scene, loadingManager = null) {
        this.scene = scene;
        this.loadingManager = loadingManager;
        this.keys = {};

        // Размеры хитбокса
        this.w = 0.55;
        this.standH = 1.8;
        this.crouchH = 0.95;
        this.crawlH = 0.45;
        this.h = 1.8;

        // Состояния
        this.isCrouching = false;
        this.isLying = false;
        this.isPushing = false;
        this.isInteracting = false;
        this.wantsToStand = true;

        // Физика и скорости
        this.velX = 0;
        this.velY = 0;
        this.targetVelX = 0;

        this.maxSpeed = 5.8;
        this.pushSpeed = 1.15;
        this.crouchSpeed = 2.8;
        this.crawlSpeed = 1.6;
        this.accel = 24.0;
        this.gravity = -26.0;
        this.jumpForce = 8.6;

        this.isGrounded = false;
        this.wasGrounded = false;
        this.coyoteTimer = 0;
        this.targetRotationY = Math.PI / 2;
        this.turnSpeed = 6.0;

        this.lightOn = true;
        this.spawnX = -6;
        this.spawnY = 0.4;
        this.isFinished = false;
        this.finishPhase = 0;
        this.finishTimer = 0;

        this.isDancing = false;
        this.danceIndex = 0;
        this.danceChain = ['dance_uprock', 'dance_freeze'];

        // 3D-контейнеры
        this.mesh = new THREE.Group();
        this.mesh.position.set(this.spawnX, this.spawnY, 0);
        this.mesh.rotation.y = Math.PI / 2;
        this.scene.add(this.mesh);

        this.bodyGroup = new THREE.Group();
        this.mesh.add(this.bodyGroup);

        this.placeholderMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.3, 0.4, 1.65, 16),
            new THREE.MeshStandardMaterial({ color: 0x556677, roughness: 0.8 })
        );
        this.placeholderMesh.position.y = 0.85;
        this.bodyGroup.add(this.placeholderMesh);

        // --- МОДУЛЬ КОНОГОНКИ НА КАСКЕ ---
        this.headLampGroup = new THREE.Group();

        // 1. Луч света прожектора с МЯГКИМ рассеиванием (penumbra = 0.85)
        this.headLight = new THREE.SpotLight(0xffeedd, 7.5, 24, Math.PI / 4.8, 0.85, 1.2);
        this.headLight.position.set(0, 0.22, 0.28);
        this.headLight.castShadow = true;
        this.headLight.shadow.mapSize.width = 1024;
        this.headLight.shadow.mapSize.height = 1024;
        this.headLight.shadow.camera.near = 0.2;
        this.headLight.shadow.camera.far = 28;
        this.headLight.shadow.bias = 0.0001;
        this.headLight.shadow.normalBias = 0.04;
        this.headLampGroup.add(this.headLight);

        // 2. Светящееся стекло коногонки
        this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.bulbMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16),
            this.bulbMat
        );
        this.bulbMesh.rotation.x = Math.PI / 2;
        this.bulbMesh.position.set(0, 0.22, 0.24);
        this.headLampGroup.add(this.bulbMesh);

        // 3. Мягкая дымка луча в воздухе (плавное затухание, без резких границ)
        const coneCanvas = document.createElement('canvas');
        coneCanvas.width = 64;
        coneCanvas.height = 256;
        const cctx = coneCanvas.getContext('2d');
        const grad = cctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, 'rgba(255, 240, 210, 0.22)');
        grad.addColorStop(0.2, 'rgba(210, 235, 255, 0.08)');
        grad.addColorStop(0.7, 'rgba(180, 220, 255, 0.02)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cctx.fillStyle = grad;
        cctx.fillRect(0, 0, 64, 256);

        const coneTex = new THREE.CanvasTexture(coneCanvas);
        // Увеличили длину луча с 2.4м до 4.8м, чтобы он естественно таял в воздухе
        const coneGeo = new THREE.ConeGeometry(1.2, 4.8, 24, 1, true);
        coneGeo.translate(0, -2.4, 0);
        coneGeo.rotateX(-Math.PI / 2);

        this.volumetricBeam = new THREE.Mesh(
            coneGeo,
            new THREE.MeshBasicMaterial({
                map: coneTex,
                transparent: true,
                opacity: 0.14,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        this.volumetricBeam.position.set(0, 0.22, 0.28);
        this.headLampGroup.add(this.volumetricBeam);

        // 4. Таргет света
        this.lightTarget = new THREE.Object3D();
        this.scene.add(this.lightTarget);
        this.headLight.target = this.lightTarget;

        // 5. Контурная подсветка силуэта
        const heroLight = new THREE.PointLight(0xaac4dd, 0.25, 2.0);
        heroLight.position.set(0, 1.3, -0.4);
        heroLight.castShadow = false;
        this.mesh.add(heroLight);

        // Анимации
        this.mixer = null;
        this.actions = {};
        this.currentAction = null;

        this._setupInputs();
        this._loadAssets();
    }

    _setupInputs() {
        window.addEventListener('keydown', (e) => {
            if (this.isFinished || this.isInteracting) return;
            this.keys[e.code] = true;

            if (e.code === 'KeyF') {
                this.lightOn = !this.lightOn;
                this.headLight.visible = this.lightOn;
                if (this.volumetricBeam) this.volumetricBeam.visible = this.lightOn;
                if (this.bulbMat) {
                    this.bulbMat.color.setHex(this.lightOn ? 0xffffff : 0x222222);
                }
            }

            if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
                this.wantsToStand = false;
                if (!this.isLying) {
                    this.isCrouching = true;
                    this.h = this.crouchH;
                }
            }

            if (e.code === 'KeyZ') {
                if (!this.isLying) {
                    this.isLying = true;
                    this.isCrouching = false;
                    this.wantsToStand = false;
                    this.h = this.crawlH;
                } else {
                    this.wantsToStand = true;
                }
            }
        });

        // Потеря фокуса окна: keyup не придёт, иначе клавиши "залипают"
        window.addEventListener('blur', () => {
            this.keys = {};
            if (!this.isLying) this.wantsToStand = true;
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;

            if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
                const stillHolding = this.keys['KeyC'] || this.keys['ControlLeft'] || this.keys['ControlRight'];
                if (!stillHolding && !this.isLying) {
                    this.wantsToStand = true;
                }
            }
        });
    }

    canFitHeight(targetH, solids) {
        for (let i = 0; i < solids.length; i++) {
            if (checkWallCollision(this.mesh.position.x, this.mesh.position.y, this.w, targetH, solids[i])) {
                return false;
            }
        }
        return true;
    }

    _loadAssets() {
        const ASSETS_PATH = 'hero_assets/'; // <-- ВОТ ЭТА СТРОКА БЫЛА УТЕРЯНА
        const texLoaderHero = new THREE.TextureLoader(this.loadingManager);
        const heroDiffuse = texLoaderHero.load(ASSETS_PATH + 'image0.jpg');
        heroDiffuse.colorSpace = THREE.SRGBColorSpace;
        const heroNormal = texLoaderHero.load(ASSETS_PATH + 'image2.jpg');

        const fbxLoader = new FBXLoader(this.loadingManager);

        fbxLoader.load(ASSETS_PATH + 'Idle.fbx', (baseFbx) => {
            if (this.placeholderMesh) {
                this.bodyGroup.remove(this.placeholderMesh);
            }

            const box = new THREE.Box3().setFromObject(baseFbx);
            const size = new THREE.Vector3();
            box.getSize(size);
            const scaleFactor = 1.75 / (size.y || 1);
            baseFbx.scale.setScalar(scaleFactor);
            baseFbx.position.set(0, 0, 0);

            baseFbx.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = false;
                    child.material = new THREE.MeshStandardMaterial({
                        map: heroDiffuse,
                        normalMap: heroNormal,
                        roughness: 0.75,
                        metalness: 0.1
                    });
                }
            });

            this.bodyGroup.add(baseFbx);

            let headBone = null;
            this.hipsBone = null;

            baseFbx.traverse((child) => {
                if (child.isBone) {
                    if (child.name.includes('Head') && !child.name.includes('Top')) {
                        headBone = child;
                    }
                    const lowerName = child.name.toLowerCase();
                    if (lowerName.includes('hips') || lowerName.includes('pelvis') || lowerName.includes('root')) {
                        if (!this.hipsBone) {
                            this.hipsBone = child;
                        }
                    }
                }
            });

            this.headBone = headBone;
            if (headBone) {
                headBone.add(this.headLampGroup);
            } else {
                this.bodyGroup.add(this.headLampGroup);
                this.headLampGroup.position.set(0, 1.62, 0.15);
            }

            this.mixer = new THREE.AnimationMixer(baseFbx);

            this.mixer.addEventListener('finished', (e) => {
                if (!this.isDancing) return;

                const currentDanceAnim = this.danceChain[this.danceIndex];
                if (e.action === this.actions[currentDanceAnim]) {
                    this.danceIndex++;

                    if (this.danceIndex < this.danceChain.length) {
                        const nextAnim = this.danceChain[this.danceIndex];
                        this.fadeToAction(nextAnim, 0.1);
                    } else {
                        this.stopDance();
                    }
                }
            });

            if (baseFbx.animations && baseFbx.animations.length > 0) {
                this.actions['idle'] = this.mixer.clipAction(baseFbx.animations[0]);
                this.currentAction = this.actions['idle'];
                this.currentAction.play();
            }

            const extraAnims = [
                { name: 'walk', file: ASSETS_PATH + 'Slow Run.fbx' },
                { name: 'crouch', file: ASSETS_PATH + 'Crouched Walking.fbx' },
                { name: 'crawl', file: ASSETS_PATH + 'Low Crawl.fbx' },
                { name: 'jump', file: ASSETS_PATH + 'Jump.fbx' },
                { name: 'push', file: ASSETS_PATH + 'Pushing.fbx' },
                { name: 'opening', file: ASSETS_PATH + 'Opening.fbx' },
                { name: 'pickup', file: ASSETS_PATH + 'Unarmed Grab Torch From Floor.fbx' },
                { name: 'climb', file: ASSETS_PATH + 'Climbing Ladder.fbx' },
                { name: 'dance_uprock', file: ASSETS_PATH + 'Dance (uprock).fbx' },
                { name: 'dance_freeze', file: ASSETS_PATH + 'Dance (freeze).fbx' }
            ];

            extraAnims.forEach((anim) => {
                fbxLoader.load(anim.file, (animFbx) => {
                    if (animFbx.animations && animFbx.animations.length > 0) {
                        const clip = animFbx.animations[0];

                        // Очистка поступательного смещения таза для стабильности позиции
                        if (anim.name.startsWith('dance_')) {
                            clip.tracks = clip.tracks.filter(track => {
                                if (track.name.toLowerCase().includes('hips.position') || 
                                    track.name.toLowerCase().includes('root.position')) {
                                    for (let i = 0; i < track.values.length; i += 3) {
                                        track.values[i] = 0;
                                        track.values[i + 2] = 0;
                                    }
                                }
                                return true;
                            });
                        }

                        const action = this.mixer.clipAction(clip);
                        if (anim.name === 'push') {
                            action.timeScale = 1.35;
                        }
                        if (anim.name === 'opening') {
                            action.setLoop(THREE.LoopOnce, 1);
                            action.clampWhenFinished = true;
                        }
                        if (anim.name === 'pickup') {
                            action.setLoop(THREE.LoopOnce, 1);
                            action.clampWhenFinished = true;
                            action.timeScale = 1.25;
                        }
                        if (anim.name === 'climb') {
                            action.timeScale = 1.1;
                        }
                        if (anim.name.startsWith('dance_')) {
                            action.setLoop(THREE.LoopOnce, 1);
                            action.clampWhenFinished = true;
                        }
                        this.actions[anim.name] = action;
                    }
                }, undefined, (err) => {
                    console.warn(`Не удалось загрузить клип: ${anim.file}`, err);
                });
            });
        }, undefined, (err) => {
            console.error('Ошибка загрузки hero_assets/Idle.fbx:', err);
        });
    }

    fadeToAction(name, duration = 0.15) {
        const nextAction = this.actions[name];
        if (!nextAction || this.currentAction === nextAction) return;

        if (this.currentAction) {
            this.currentAction.fadeOut(duration);
        }
        nextAction.reset().fadeIn(duration).play();
        this.currentAction = nextAction;
    }

    startDance() {
        if (this.isDancing || this.isFinished || this.isInteracting || this.isCrouching || this.isLying || !this.isGrounded) return;
        this.isDancing = true;
        this.danceIndex = 0;
        this.velX = 0;
        this.targetVelX = 0;
        this.fadeToAction(this.danceChain[0], 0.15);
    }

    stopDance() {
        if (!this.isDancing) return;
        this.isDancing = false;
        this.danceIndex = 0;
        this.fadeToAction('idle', 0.2);
    }

    update(dt, solids, crates) {
        if (this.mixer) this.mixer.update(dt);

        // Прерывание танца движением
        if (this.isDancing) {
            const wantsMove = this.keys['KeyA'] || this.keys['KeyD'] || this.keys['ArrowLeft'] || this.keys['ArrowRight'] || this.keys['Space'] || this.keys['KeyW'];
            if (wantsMove) {
                this.stopDance();
            } else {
                this.velX = 0;
                this.targetVelX = 0;
                return;
            }
        }

        if (this.isFinished) {
            this.velX = 0;
            this.velY = 0;
            this.targetVelX = 0;
            return;
        }

        if (this.isInteracting) {
            this.velX = 0;
            this.targetVelX = 0;
            this.fadeToAction('opening', 0.15);
            return;
        }

        if (this.wantsToStand) {
            if (this.isLying) {
                if (this.canFitHeight(this.standH, solids)) {
                    this.isLying = false;
                    this.isCrouching = false;
                    this.h = this.standH;
                } else if (this.canFitHeight(this.crouchH, solids)) {
                    this.isLying = false;
                    this.isCrouching = true;
                    this.h = this.crouchH;
                }
            } else if (this.isCrouching) {
                const stillHoldingCrouch = this.keys['KeyC'] || this.keys['ControlLeft'] || this.keys['ControlRight'];
                if (!stillHoldingCrouch && this.canFitHeight(this.standH, solids)) {
                    this.isCrouching = false;
                    this.h = this.standH;
                }
            }
        }

        let currentSpeed = this.maxSpeed;
        if (this.isPushing) currentSpeed = this.pushSpeed;
        else if (this.isLying) currentSpeed = this.crawlSpeed;
        else if (this.isCrouching) currentSpeed = this.crouchSpeed;

        this.targetVelX = 0;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.targetVelX -= currentSpeed;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) this.targetVelX += currentSpeed;

        this.velX += (this.targetVelX - this.velX) * Math.min(this.accel * dt, 1.0);

        if (this.targetVelX > 0.15) this.targetRotationY = Math.PI / 2;
        else if (this.targetVelX < -0.15) this.targetRotationY = -Math.PI / 2;

        const rotDiff = this.targetRotationY - this.mesh.rotation.y;
        this.mesh.rotation.y += rotDiff * Math.min(this.turnSpeed * dt, 1.0);

        if (this.isGrounded) this.coyoteTimer = 0.14;
        else this.coyoteTimer -= dt;

        const jumpKeyPressed = this.keys['KeyW'] || this.keys['Space'] || this.keys['ArrowUp'];
        if (jumpKeyPressed && this.coyoteTimer > 0 && !this.isLying && !this.isCrouching) {
            this.velY = this.jumpForce;
            this.isGrounded = false;
            this.coyoteTimer = 0;
            this.isPushing = false;
        }

        this.velY += this.gravity * dt;

        // Физика толкания ящиков
        let newX = this.mesh.position.x + this.velX * dt;
        let touchingBox = false;
        const handOffset = 0.38;

        crates.forEach((c) => {
            const crateTop = c.y + c.h / 2;
            const crateBottom = c.y - c.h / 2;

            const isAboveCrate = this.mesh.position.y >= crateTop - 0.15;
            const overlapY = (!isAboveCrate) && (this.mesh.position.y + 0.15 < crateTop) && (this.mesh.position.y + this.h > crateBottom + 0.1);

            if (overlapY) {
                const crateLeft = c.x - c.w / 2;
                const crateRight = c.x + c.w / 2;

                if (this.velX > 0.1 && this.mesh.position.x < crateLeft) {
                    if (newX + this.w / 2 + handOffset >= crateLeft) {
                        if (this.isGrounded) {
                            touchingBox = true;
                            let targetCrateX = newX + this.w / 2 + handOffset + c.w / 2;
                            let crateBlocked = false;

                            solids.forEach((s) => {
                                if (checkWallCollision(targetCrateX, c.y - c.h / 2, c.w, c.h, s)) {
                                    crateBlocked = true;
                                    targetCrateX = s.left - c.w / 2;
                                }
                            });

                            c.x = targetCrateX;
                            newX = c.x - c.w / 2 - this.w / 2 - handOffset;
                            if (crateBlocked) this.velX = 0;
                        } else {
                            newX = crateLeft - this.w / 2 - handOffset;
                            this.velX = 0;
                        }
                    }
                } else if (this.velX < -0.1 && this.mesh.position.x > crateRight) {
                    if (newX - this.w / 2 - handOffset <= crateRight) {
                        if (this.isGrounded) {
                            touchingBox = true;
                            let targetCrateX = newX - this.w / 2 - handOffset - c.w / 2;
                            let crateBlocked = false;

                            solids.forEach((s) => {
                                if (checkWallCollision(targetCrateX, c.y - c.h / 2, c.w, c.h, s)) {
                                    crateBlocked = true;
                                    targetCrateX = s.right + c.w / 2;
                                }
                            });

                            c.x = targetCrateX;
                            newX = c.x + c.w / 2 + this.w / 2 + handOffset;
                            if (crateBlocked) this.velX = 0;
                        } else {
                            newX = crateRight + this.w / 2 + handOffset;
                            this.velX = 0;
                        }
                    }
                }
            }
        });

        this.isPushing = touchingBox && this.isGrounded && Math.abs(this.targetVelX) > 0.2 && this.velY <= 0;

        solids.forEach((s) => {
            if (checkWallCollision(newX, this.mesh.position.y, this.w, this.h, s)) {
                if (this.velX > 0) newX = s.left - this.w / 2;
                else if (this.velX < 0) newX = s.right + this.w / 2;
                this.velX = 0;
            }
        });
        this.mesh.position.x = newX;

        // Вертикальные коллизии
        this.wasGrounded = this.isGrounded;
        let newY = this.mesh.position.y + this.velY * dt;
        this.isGrounded = false;

        solids.forEach((s) => {
            const overX = (this.mesh.position.x + this.w / 2 > s.left + 0.05) &&
                          (this.mesh.position.x - this.w / 2 < s.right - 0.05);

            if (overX && this.mesh.position.y >= s.top - 0.35 && newY <= s.top) {
                newY = s.top;
                this.velY = 0;
                this.isGrounded = true;
            }
        });

        crates.forEach((c) => {
            const crateTop = c.y + c.h / 2;
            const overCrateX = (this.mesh.position.x + this.w / 2 > c.x - c.w / 2 + 0.05) &&
                               (this.mesh.position.x - this.w / 2 < c.x + c.w / 2 - 0.05);

            if (overCrateX && this.mesh.position.y >= crateTop - 0.38 && newY <= crateTop) {
                newY = crateTop;
                this.velY = 0;
                this.isGrounded = true;
            }
        });
        this.mesh.position.y = newY;

        if (this.wasGrounded && !this.isGrounded && this.isLying && this.velY < -4) {
            this.isLying = false;
            this.wantsToStand = true;
            this.h = this.crouchH;
        }

        if (!this.wasGrounded && this.isGrounded) {
            const holdingCrouch = this.keys['KeyC'] || this.keys['ControlLeft'] || this.keys['ControlRight'];
            if (!holdingCrouch && this.canFitHeight(this.standH, solids)) {
                this.isLying = false;
                this.isCrouching = false;
                this.wantsToStand = true;
                this.h = this.standH;
            } else if (this.canFitHeight(this.crouchH, solids)) {
                this.isLying = false;
                this.isCrouching = true;
                this.wantsToStand = !holdingCrouch;
                this.h = this.crouchH;
            }
        }

        // --- ТОЧНОЕ НАПРАВЛЕНИЕ ЛУЧА ФОНАРЯ ---
        const forwardX = Math.sin(this.mesh.rotation.y);
        const forwardZ = Math.cos(this.mesh.rotation.y);

        if (this.lightTarget) {
            this.lightTarget.position.set(
                this.mesh.position.x + forwardX * 7.0,
                this.mesh.position.y + 0.4,
                this.mesh.position.z + forwardZ * 7.0
            );
            this.lightTarget.updateMatrixWorld();
        }

        // Наклон тела по склону: ползём вниз головой вперёд-вниз, вверх — вперёд-вверх
        const gy = (x) => { let g = -10; for (const s of solids) if (x > s.left && x < s.right && s.top <= this.mesh.position.y + 0.4) g = Math.max(g, s.top); return g; };
        const px = this.mesh.position.x;
        const a0 = gy(px - 0.7), a1 = gy(px + 0.7);
        const slope = a0 > -10 && a1 > -10 ? (a1 - a0) / 1.4 : 0;
        const face = Math.sin(this.mesh.rotation.y) >= 0 ? 1 : -1;
        const tilt = this.isLying && this.isGrounded ? Math.max(-0.6, Math.min(0.6, Math.atan(-slope * face))) : 0;
        this.bodyGroup.rotation.x += (tilt - this.bodyGroup.rotation.x) * Math.min(1, dt * 6);

        // Стейт-машина анимаций
        if (this.mixer && Object.keys(this.actions).length > 0) {
            if (this.isDancing) return;

            const isMoving = Math.abs(this.velX) > 0.15;

            if (!this.isGrounded && !(this.isLying && this.velY > -4)) {
                this.fadeToAction('jump', 0.12);
            } else if (this.isPushing) {
                this.fadeToAction('push', 0.15);
                if (this.actions['push']) {
                    this.actions['push'].paused = false;
                    this.actions['push'].timeScale = 0.95 + Math.abs(this.velX) * 0.45;
                }
            } else if (this.isLying) {
                this.fadeToAction('crawl', 0.2);
                if (this.actions['crawl']) this.actions['crawl'].paused = !isMoving;
            } else if (this.isCrouching) {
                this.fadeToAction('crouch', 0.15);
                if (this.actions['crouch']) this.actions['crouch'].paused = !isMoving;
            } else if (isMoving) {
                if (this.actions['walk']) this.actions['walk'].paused = false;
                this.fadeToAction('walk', 0.2);
            } else {
                this.fadeToAction('idle', 0.25);
            }
        }
    }

    respawn() {
        this.mesh.position.set(this.spawnX, this.spawnY, 0);
        this.velX = 0;
        this.velY = 0;
        this.isLying = false;
        this.isCrouching = false;
        this.isPushing = false;
        this.isInteracting = false;
        this.wantsToStand = true;
        this.h = this.standH;
    }
}