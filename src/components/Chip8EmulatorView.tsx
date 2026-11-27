import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, Cpu } from 'lucide-react';
import { BUILTIN_CHIP8_ROMS, Chip8Snapshot, Chip8VM } from '../emulators/chip8';
import { GameComponentProps, VirtualButton } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

interface Chip8EmulatorViewProps extends GameComponentProps {
  externalRomBuffer?: Uint8Array | null;
  externalRomName?: string | null;
}

export const Chip8EmulatorView: React.FC<Chip8EmulatorViewProps> = ({
  isPaused,
  onScoreChange,
  virtualInput,
  restartSignal,
  pixelCrisp,
  gameConfig,
  onRequestSaveRef,
  externalRomBuffer,
  externalRomName,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vmRef = useRef<Chip8VM>(new Chip8VM());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const [selectedRomId, setSelectedRomId] = useState<string>(BUILTIN_CHIP8_ROMS[0].id);
  const [customRomName, setCustomRomName] = useState<string | null>(null);
  const [phosphorTheme, setPhosphorTheme] = useState<'amber' | 'green'>('amber');

  const loadBuiltin = useCallback(
    (romId: string) => {
      const found = BUILTIN_CHIP8_ROMS.find((r) => r.id === romId) ?? BUILTIN_CHIP8_ROMS[0];
      vmRef.current.loadROM(found.bytes);
      setSelectedRomId(found.id);
      setCustomRomName(null);
      onScoreChange(0);
    },
    [onScoreChange]
  );

  // Load initial or external .ch8 ROM
  useEffect(() => {
    if (externalRomBuffer && externalRomBuffer.length > 0) {
      vmRef.current.loadROM(externalRomBuffer);
      setCustomRomName(externalRomName || '사용자 ROM.ch8');
      onScoreChange(0);
    } else {
      loadBuiltin(BUILTIN_CHIP8_ROMS[0].id);
    }
  }, [externalRomBuffer, externalRomName, loadBuiltin, onScoreChange]);

  // Save/Load state hooks
  useEffect(() => {
    onRequestSaveRef?.({
      getState: () => ({
        selectedRomId,
        customRomName,
        snapshot: vmRef.current.serialize(),
      }),
      setState: (data: unknown) => {
        const parsed = data as {
          selectedRomId?: string;
          customRomName?: string | null;
          snapshot?: Chip8Snapshot;
        } | null;
        if (!parsed?.snapshot) return;
        vmRef.current.deserialize(parsed.snapshot);
        if (parsed.selectedRomId) setSelectedRomId(parsed.selectedRomId);
        setCustomRomName(parsed.customRomName ?? null);
      },
    });
  }, [onRequestSaveRef, selectedRomId, customRomName]);

  // Restart signal
  useEffect(() => {
    if (restartSignal === 0) return;
    vmRef.current.reset();
  }, [restartSignal]);

  // Keyboard mapping for CHIP-8 (covers both standard COSMAC hex pad and arrow keys)
  useEffect(() => {
    const keyToChip8 = (code: string): number[] => {
      switch (code) {
        case 'Digit1':
          return [0x1];
        case 'Digit2':
          return [0x2];
        case 'Digit3':
          return [0x3];
        case 'Digit4':
          return [0xc];
        case 'KeyQ':
          return [0x4];
        case 'KeyW':
          return [0x5];
        case 'KeyE':
          return [0x6];
        case 'KeyR':
          return [0xd];
        case 'KeyA':
          return [0x7];
        case 'KeyS':
          return [0x8];
        case 'KeyD':
          return [0x9];
        case 'KeyF':
          return [0xe];
        case 'KeyZ':
          return [0xa];
        case 'KeyX':
          return [0x0];
        case 'KeyC':
          return [0xb];
        case 'KeyV':
          return [0xf];
        // Intuitive arrow aliases for Pong / Dodge
        case 'ArrowUp':
          return [0x1, 0x2];
        case 'ArrowDown':
          return [0x4, 0x8];
        case 'ArrowLeft':
          return [0x4, 0x7];
        case 'ArrowRight':
          return [0x6, 0x9];
        case 'Space':
          return [0x5, 0x6];
        default:
          return [];
      }
    };

    const onDown = (e: KeyboardEvent) => {
      const keys = keyToChip8(e.code);
      if (keys.length > 0) {
        e.preventDefault();
        keys.forEach((k) => vmRef.current.setKey(k, true));
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const keys = keyToChip8(e.code);
      if (keys.length > 0) {
        e.preventDefault();
        keys.forEach((k) => vmRef.current.setKey(k, false));
      }
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Sync Virtual Pad to CHIP-8 keys
  useEffect(() => {
    const vm = vmRef.current;
    const set = (btn: VirtualButton, keys: number[]) => {
      keys.forEach((k) => vm.setKey(k, virtualInput[btn]));
    };
    set('UP', [0x1, 0x2]);
    set('DOWN', [0x4, 0x8]);
    set('LEFT', [0x4]);
    set('RIGHT', [0x6]);
    set('A', [0x5]);
    set('B', [0x0]);
  }, [virtualInput]);

  // 60Hz render + 10 CPU cycles per frame (~600Hz)
  useEffect(() => {
    if (isPaused) return;
    let rafId = 0;
    let lastBeepAt = 0;
    let frameAcc = 0;
    let lastTime = performance.now();

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const vm = vmRef.current;
      ctx.fillStyle = '#090B0E';
      ctx.fillRect(0, 0, 64, 32);

      ctx.fillStyle = phosphorTheme === 'amber' ? '#F59E0B' : '#34D399';
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 64; x++) {
          if (vm.display[y * 64 + x]) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      vm.drawFlag = false;
    };

    const tick = (now: number) => {
      const speedMult = readStat(configRef.current, 'chip8-collection', 'emulationSpeed', 1.0);
      const stepMs = 1000 / (60 * speedMult);
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      frameAcc += dt;

      while (frameAcc >= stepMs) {
        const vm = vmRef.current;
        for (let c = 0; c < 18; c++) {
          vm.step();
        }
        const shouldBeep = vm.tickTimers();
        if (shouldBeep && now - lastBeepAt > 90) {
          retroAudio.playTone(540, 0.06, 'square', 0.18);
          lastBeepAt = now;
        }
        if (vm.drawFlag) draw();
        frameAcc -= stepMs;
      }

      rafId = requestAnimationFrame(tick);
    };

    draw();
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, phosphorTheme]);

  const handleUpload = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    vmRef.current.loadROM(bytes);
    setCustomRomName(file.name);
  };

  const activeBuiltin = BUILTIN_CHIP8_ROMS.find((r) => r.id === selectedRomId);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full gap-3">
      <div className="flex flex-wrap items-center justify-between w-full max-w-[580px] gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {BUILTIN_CHIP8_ROMS.map((rom) => (
            <button
              key={rom.id}
              type="button"
              onClick={() => loadBuiltin(rom.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !customRomName && selectedRomId === rom.id
                  ? 'bg-[#E53935] text-white'
                  : 'bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {rom.title.split(' (')[0]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhosphorTheme((p) => (p === 'amber' ? 'green' : 'amber'))}
            className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            형광색: {phosphorTheme === 'amber' ? '앰버' : '그린'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-white cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3 h-3" />
            <span>.ch8 열기</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ch8,.c8,.rom"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload(f);
            }}
          />
        </div>
      </div>

      <div className="w-full max-w-[580px] aspect-[2/1] bg-[#090B0E] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={64}
          height={32}
          className={`w-full h-full ${pixelCrisp ? 'pixelated' : ''}`}
        />
      </div>

      <div className="flex items-center gap-2 text-xs text-zinc-400">
        <Cpu className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>
          {customRomName
            ? `실행 중: ${customRomName} (64×32 CHIP-8 VM)`
            : `${activeBuiltin?.description} · 조작: ${activeBuiltin?.controlsHint}`}
        </span>
      </div>
    </div>
  );
};
