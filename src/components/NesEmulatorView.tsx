import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Controller, NES } from 'jsnes';
import { Upload, Cpu, FileCode2 } from 'lucide-react';
import { buildHomebrewNesRom } from '../emulators/nesHomebrewRom';
import { GameComponentProps, VirtualButton } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

interface NesEmulatorViewProps extends GameComponentProps {
  externalRomBuffer?: Uint8Array | null;
  externalRomName?: string | null;
}

const SCREEN_WIDTH = 256;
const SCREEN_HEIGHT = 240;

const VIRTUAL_MAP: Array<{ btn: VirtualButton; nesBtn: number }> = [
  { btn: 'UP', nesBtn: Controller.BUTTON_UP },
  { btn: 'DOWN', nesBtn: Controller.BUTTON_DOWN },
  { btn: 'LEFT', nesBtn: Controller.BUTTON_LEFT },
  { btn: 'RIGHT', nesBtn: Controller.BUTTON_RIGHT },
  { btn: 'A', nesBtn: Controller.BUTTON_A },
  { btn: 'B', nesBtn: Controller.BUTTON_B },
  { btn: 'START', nesBtn: Controller.BUTTON_START },
  { btn: 'SELECT', nesBtn: Controller.BUTTON_SELECT },
];

export const NesEmulatorView: React.FC<NesEmulatorViewProps> = ({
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
  const nesRef = useRef<NES | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const frameBuf32Ref = useRef<Uint32Array | null>(null);
  const audioBufferLeftRef = useRef<number[]>([]);
  const audioBufferRightRef = useRef<number[]>([]);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const prevVirtualRef = useRef<Record<VirtualButton, boolean>>({
    UP: false,
    DOWN: false,
    LEFT: false,
    RIGHT: false,
    A: false,
    B: false,
    START: false,
    SELECT: false,
  });

  const [romTitle, setRomTitle] = useState<string>('내장 6502 홈브류 데모 (Star Walker)');
  const [romError, setRomError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeRomBinaryRef = useRef<string | null>(null);
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const initNesInstance = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(SCREEN_WIDTH, SCREEN_HEIGHT);
    imageDataRef.current = imgData;
    frameBuf32Ref.current = new Uint32Array(imgData.data.buffer);

    const nes = new NES({
      onFrame: (buffer: number[]) => {
        const buf32 = frameBuf32Ref.current;
        const imageData = imageDataRef.current;
        if (!buf32 || !imageData || !ctx) return;
        for (let i = 0; i < SCREEN_WIDTH * SCREEN_HEIGHT; i++) {
          buf32[i] = 0xff000000 | buffer[i];
        }
        ctx.putImageData(imageData, 0, 0);
      },
      onAudioSample: (left: number, right: number) => {
        if (audioBufferLeftRef.current.length < 4096) {
          audioBufferLeftRef.current.push(left);
          audioBufferRightRef.current.push(right);
        }
      },
    });

    nesRef.current = nes;
    return nes;
  }, []);

  const loadRomBinary = useCallback(
    (binaryStr: string, label: string) => {
      try {
        setRomError(null);
        const nes = nesRef.current ?? initNesInstance();
        if (!nes) return;
        nes.loadROM(binaryStr);
        activeRomBinaryRef.current = binaryStr;
        setRomTitle(label);
        onScoreChange(0);
      } catch (err) {
        setRomError(
          err instanceof Error
            ? `ROM 로드 실패: ${err.message}`
            : '지원하지 않는 .nes 파일 형식입니다.'
        );
      }
    },
    [initNesInstance, onScoreChange]
  );

  // Initialize NES + default or external ROM
  useEffect(() => {
    initNesInstance();
    if (externalRomBuffer && externalRomBuffer.length > 0) {
      let binary = '';
      for (let i = 0; i < externalRomBuffer.length; i++) {
        binary += String.fromCharCode(externalRomBuffer[i]);
      }
      loadRomBinary(binary, externalRomName || '사용자 ROM.nes');
    } else {
      const demo = buildHomebrewNesRom();
      loadRomBinary(demo, '내장 6502 홈브류 데모 (Star Walker)');
    }
  }, [externalRomBuffer, externalRomName, initNesInstance, loadRomBinary]);

  // Expose Save/Load State
  useEffect(() => {
    onRequestSaveRef?.({
      getState: () => {
        if (!nesRef.current) return null;
        return {
          romTitle,
          nesState: nesRef.current.toJSON(),
        };
      },
      setState: (data: unknown) => {
        const parsed = data as { romTitle?: string; nesState?: unknown } | null;
        if (!parsed?.nesState || !nesRef.current) return;
        try {
          nesRef.current.fromJSON(parsed.nesState);
          if (parsed.romTitle) setRomTitle(parsed.romTitle);
          setRomError(null);
        } catch {
          setRomError('저장된 상태가 현재 ROM과 호환되지 않습니다.');
        }
      },
    });
  }, [onRequestSaveRef, romTitle]);

  // Handle Restart signal
  useEffect(() => {
    if (restartSignal === 0) return;
    if (activeRomBinaryRef.current) {
      loadRomBinary(activeRomBinaryRef.current, romTitle);
    } else {
      nesRef.current?.reset();
    }
  }, [restartSignal, loadRomBinary, romTitle]);

  // Setup Web Audio APU output
  useEffect(() => {
    const audioCtx = retroAudio.getContext();
    if (!audioCtx || scriptNodeRef.current) return;
    try {
      const node = audioCtx.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = (e) => {
        const outL = e.outputBuffer.getChannelData(0);
        const outR = e.outputBuffer.getChannelData(1);
        const bufL = audioBufferLeftRef.current;
        const bufR = audioBufferRightRef.current;
        const vol = retroAudio.isEnabled() ? retroAudio.getVolume() : 0;

        for (let i = 0; i < outL.length; i++) {
          outL[i] = bufL.length > 0 ? (bufL.shift() ?? 0) * vol : 0;
          outR[i] = bufR.length > 0 ? (bufR.shift() ?? 0) * vol : 0;
        }
      };
      node.connect(audioCtx.destination);
      scriptNodeRef.current = node;
    } catch {
      // Ignore if AudioContext not unlocked yet
    }

    return () => {
      if (scriptNodeRef.current) {
        scriptNodeRef.current.disconnect();
        scriptNodeRef.current = null;
      }
    };
  }, []);

  // Main 60fps emulation loop (scaled by emulationSpeed stat)
  useEffect(() => {
    if (isPaused) return;
    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      const speedMult = readStat(configRef.current, 'nes-emulator', 'emulationSpeed', 1.0);
      const stepMs = 1000 / (60 * speedMult);
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      acc += dt;
      while (acc >= stepMs) {
        if (nesRef.current && !romError) {
          try {
            nesRef.current.frame();
          } catch {
            // Keep resilient
          }
        }
        acc -= stepMs;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, romError]);

  // Keyboard bindings
  useEffect(() => {
    const mapKey = (code: string): number | null => {
      switch (code) {
        case 'ArrowUp':
        case 'KeyW':
          return Controller.BUTTON_UP;
        case 'ArrowDown':
        case 'KeyS':
          return Controller.BUTTON_DOWN;
        case 'ArrowLeft':
        case 'KeyA':
          return Controller.BUTTON_LEFT;
        case 'ArrowRight':
        case 'KeyD':
          return Controller.BUTTON_RIGHT;
        case 'KeyX':
        case 'Space':
          return Controller.BUTTON_A;
        case 'KeyZ':
          return Controller.BUTTON_B;
        case 'Enter':
          return Controller.BUTTON_START;
        case 'ShiftRight':
        case 'ShiftLeft':
          return Controller.BUTTON_SELECT;
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const btn = mapKey(e.code);
      if (btn !== null && nesRef.current) {
        e.preventDefault();
        nesRef.current.buttonDown(1, btn);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const btn = mapKey(e.code);
      if (btn !== null && nesRef.current) {
        e.preventDefault();
        nesRef.current.buttonUp(1, btn);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Sync virtual gamepad input
  useEffect(() => {
    const nes = nesRef.current;
    if (!nes) return;
    for (const { btn, nesBtn } of VIRTUAL_MAP) {
      const curr = virtualInput[btn];
      const prev = prevVirtualRef.current[btn];
      if (curr !== prev) {
        if (curr) nes.buttonDown(1, nesBtn);
        else nes.buttonUp(1, nesBtn);
        prevVirtualRef.current[btn] = curr;
      }
    }
  }, [virtualInput]);

  const handleFile = async (file: File) => {
    const buf = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < buf.length; i++) {
      binary += String.fromCharCode(buf[i]);
    }
    loadRomBinary(binary, file.name);
  };

  return (
    <div
      className="relative flex flex-col items-center justify-center w-full h-full gap-3"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
    >
      <div className="flex flex-wrap items-center justify-between w-full max-w-[560px] gap-2 px-1 text-xs text-zinc-400">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-3.5 h-3.5 text-[#E53935] shrink-0" />
          <span className="truncate font-medium text-zinc-200">{romTitle}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              loadRomBinary(buildHomebrewNesRom(), '내장 6502 홈브류 데모 (Star Walker)')
            }
            className="px-2.5 py-1 text-xs text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            기본 데모
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-[#E53935] hover:bg-[#D32F2F] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3 h-3" />
            <span>.nes 파일 열기</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".nes"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[256/240] bg-black rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={SCREEN_WIDTH}
          height={SCREEN_HEIGHT}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {isDragging && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#E53935] rounded-lg">
            <FileCode2 className="w-8 h-8 text-[#E53935]" />
            <p className="text-sm font-medium text-white">.nes 롬 파일을 여기에 놓으세요</p>
          </div>
        )}

        {romError && (
          <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="text-sm text-red-400">{romError}</p>
            <button
              type="button"
              onClick={() =>
                loadRomBinary(buildHomebrewNesRom(), '내장 6502 홈브류 데모 (Star Walker)')
              }
              className="px-4 py-2 text-xs font-medium bg-[#E53935] text-white rounded cursor-pointer"
            >
              내장 데모로 복구
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-zinc-400 text-center">
        방향키로 우주선 이동 · X/Space(A) 색상 전환 · 보유 중인 <span className="font-mono-num text-zinc-300">.nes</span> 파일을 화면에 끌어다 놓아 바로 실행할 수 있습니다.
      </p>
    </div>
  );
};
