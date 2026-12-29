import * as THREE from 'three';

export class AudioManager {
    constructor(camera) {
        this.listener = new THREE.AudioListener();
        camera.add(this.listener);

        this.audioLoader = new THREE.AudioLoader();
        this.buffers = {};
        this.unlocked = false;
        this.channels = {};

        // Ваши точные имена файлов
        // Если лежат прямо в корне — замените 'sounds/...' на просто 'filename.mp3'
        const SOUND_FILES = {
            ambient: 'sounds/soundreality-wasteland-233367.mp3',
            step:    'sounds/running-on-concrete.mp3',
            jump:    'sounds/shoe-jumping-on-a-tree.mp3',
            push:    'sounds/freesound_community-pushing-short-37321.mp3'
        };

        this.ambientSound = new THREE.Audio(this.listener);

        // Предзагрузка всех файлов
        for (const [key, path] of Object.entries(SOUND_FILES)) {
            this.audioLoader.load(
                path,
                (buffer) => {
                    this.buffers[key] = buffer;
                    if (key === 'ambient' && this.unlocked) {
                        this._startAmbient();
                    }
                },
                undefined,
                (err) => {
                    // Фолбэк: пробуем загрузить из корня, если нет папки sounds/
                    this.audioLoader.load(path.replace('sounds/', ''), (b) => {
                        this.buffers[key] = b;
                        if (key === 'ambient' && this.unlocked) this._startAmbient();
                    });
                }
            );
        }

        // Запуск аудио при первом действии игрока (политика браузеров)
        const unlock = () => {
            if (this.listener.context.state === 'suspended') {
                this.listener.context.resume();
            }
            this.unlocked = true;
            if (this.buffers['ambient'] && !this.ambientSound.isPlaying) {
                this._startAmbient();
            }
            window.removeEventListener('keydown', unlock);
            window.removeEventListener('pointerdown', unlock);
        };

        window.addEventListener('keydown', unlock);
        window.addEventListener('pointerdown', unlock);
    }

    _startAmbient() {
        if (!this.buffers['ambient']) return;
        this.ambientSound.setBuffer(this.buffers['ambient']);
        this.ambientSound.setLoop(true);
        this.ambientSound.setVolume(this.musicVol ?? 0.4); // чистый, не глушащий игру фон
        this.ambientSound.play();
    }

    // Короткий фрагмент файла с быстрым затуханием; на одном канале новый звук обрывает предыдущий
    _playOneShot(key, volume = 0.5, detuneSpread = 50, offset = 0, dur = 0.3, channel = 'foot') {
        if (!this.unlocked || !this.buffers[key]) return;
        const ctx = this.listener.context, t = ctx.currentTime;
        const prev = this.channels[channel];
        if (prev) { prev.g.gain.cancelScheduledValues(t); prev.g.gain.setTargetAtTime(0, t, 0.015); prev.src.stop(t + 0.08); }
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = this.buffers[key];
        src.detune.value = (Math.random() - 0.5) * detuneSpread;
        g.gain.setValueAtTime(volume, t);
        g.gain.setValueAtTime(volume, t + Math.max(0, dur - 0.08));
        g.gain.linearRampToValueAtTime(0, t + dur);
        src.connect(g).connect(this.listener.getInput());
        const off = Math.min(offset, Math.max(0, src.buffer.duration - dur));
        src.start(t, off, dur);
        this.channels[channel] = { src, g };
    }

    // 1. Шаг по бетону
    playFootstep() {
        this._playOneShot('step', 0.35, 80, Math.random() * 2.4, 0.28);
    }

    // 2. Прыжок
    playJump() {
        this._playOneShot('jump', 0.45, 60, 0, 0.5);
    }

    // 3. Приземление
    playLand() {
        this._playOneShot('jump', 0.55, 40, 1.0, 0.35);
    }

    // 4. Взлом / сдвиг гермодвери
    playDoorUnlock() {
        this._playOneShot('push', 0.85, 0, 0, 1.6, 'door');
    }

    // 5. Толкание ящика (если игрок его двигает)
    playPushCrate() {
        this._playOneShot('push', 0.4, 40, 0, 0.6, 'push');
    }
}