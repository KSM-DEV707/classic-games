const FONTSET = [
  0xf0, 0x90, 0x90, 0x90, 0xf0, // 0
  0x20, 0x60, 0x20, 0x20, 0x70, // 1
  0xf0, 0x10, 0xf0, 0x80, 0xf0, // 2
  0xf0, 0x10, 0xf0, 0x10, 0xf0, // 3
  0x90, 0x90, 0xf0, 0x10, 0x10, // 4
  0xf0, 0x80, 0xf0, 0x10, 0xf0, // 5
  0xf0, 0x80, 0xf0, 0x90, 0xf0, // 6
  0xf0, 0x10, 0x20, 0x40, 0x40, // 7
  0xf0, 0x90, 0xf0, 0x90, 0xf0, // 8
  0xf0, 0x90, 0xf0, 0x10, 0xf0, // 9
  0xf0, 0x90, 0xf0, 0x90, 0x90, // A
  0xe0, 0x90, 0xe0, 0x90, 0xe0, // B
  0xf0, 0x80, 0x80, 0x80, 0xf0, // C
  0xe0, 0x90, 0x90, 0x90, 0xe0, // D
  0xf0, 0x80, 0xf0, 0x80, 0xf0, // E
  0xf0, 0x80, 0xf0, 0x80, 0x80, // F
];

export interface Chip8Snapshot {
  memory: number[];
  v: number[];
  i: number;
  pc: number;
  stack: number[];
  sp: number;
  delayTimer: number;
  soundTimer: number;
  display: number[];
}

export class Chip8VM {
  public memory = new Uint8Array(4096);
  public v = new Uint8Array(16);
  public i = 0;
  public pc = 0x200;
  public stack = new Uint16Array(16);
  public sp = 0;
  public delayTimer = 0;
  public soundTimer = 0;
  public display = new Uint8Array(64 * 32);
  public keypad = new Uint8Array(16);
  public waitingKeyReg: number | null = null;
  public drawFlag = true;
  private lastRom: Uint8Array = new Uint8Array(0);

  constructor() {
    this.reset();
  }

  public reset() {
    this.memory.fill(0);
    this.v.fill(0);
    this.i = 0;
    this.pc = 0x200;
    this.stack.fill(0);
    this.sp = 0;
    this.delayTimer = 0;
    this.soundTimer = 0;
    this.display.fill(0);
    this.keypad.fill(0);
    this.waitingKeyReg = null;
    this.drawFlag = true;

    for (let k = 0; k < FONTSET.length; k++) {
      this.memory[0x50 + k] = FONTSET[k];
    }
    if (this.lastRom.length > 0) {
      for (let k = 0; k < this.lastRom.length && 0x200 + k < 4096; k++) {
        this.memory[0x200 + k] = this.lastRom[k];
      }
    }
  }

  public loadROM(rom: Uint8Array) {
    this.lastRom = new Uint8Array(rom);
    this.reset();
  }

  public setKey(keyIdx: number, pressed: boolean) {
    if (keyIdx < 0 || keyIdx > 15) return;
    this.keypad[keyIdx] = pressed ? 1 : 0;
    if (pressed && this.waitingKeyReg !== null) {
      this.v[this.waitingKeyReg] = keyIdx;
      this.waitingKeyReg = null;
    }
  }

  public tickTimers(): boolean {
    if (this.delayTimer > 0) this.delayTimer--;
    const beep = this.soundTimer > 0;
    if (this.soundTimer > 0) this.soundTimer--;
    return beep;
  }

  public step() {
    if (this.waitingKeyReg !== null) return;
    if (this.pc < 0 || this.pc >= 4095) {
      this.pc = 0x200;
      return;
    }

    const opcode = (this.memory[this.pc] << 8) | this.memory[this.pc + 1];
    this.pc += 2;

    const x = (opcode & 0x0f00) >> 8;
    const y = (opcode & 0x00f0) >> 4;
    const n = opcode & 0x000f;
    const nn = opcode & 0x00ff;
    const nnn = opcode & 0x0fff;

    switch (opcode & 0xf000) {
      case 0x0000:
        if (opcode === 0x00e0) {
          this.display.fill(0);
          this.drawFlag = true;
        } else if (opcode === 0x00ee) {
          if (this.sp > 0) {
            this.sp--;
            this.pc = this.stack[this.sp];
          }
        }
        break;
      case 0x1000:
        this.pc = nnn;
        break;
      case 0x2000:
        if (this.sp < 16) {
          this.stack[this.sp] = this.pc;
          this.sp++;
        }
        this.pc = nnn;
        break;
      case 0x3000:
        if (this.v[x] === nn) this.pc += 2;
        break;
      case 0x4000:
        if (this.v[x] !== nn) this.pc += 2;
        break;
      case 0x5000:
        if (n === 0 && this.v[x] === this.v[y]) this.pc += 2;
        break;
      case 0x6000:
        this.v[x] = nn;
        break;
      case 0x7000:
        this.v[x] = (this.v[x] + nn) & 0xff;
        break;
      case 0x8000:
        switch (n) {
          case 0x0:
            this.v[x] = this.v[y];
            break;
          case 0x1:
            this.v[x] |= this.v[y];
            break;
          case 0x2:
            this.v[x] &= this.v[y];
            break;
          case 0x3:
            this.v[x] ^= this.v[y];
            break;
          case 0x4: {
            const sum = this.v[x] + this.v[y];
            this.v[0xf] = sum > 0xff ? 1 : 0;
            this.v[x] = sum & 0xff;
            break;
          }
          case 0x5: {
            const borrow = this.v[x] >= this.v[y] ? 1 : 0;
            this.v[x] = (this.v[x] - this.v[y]) & 0xff;
            this.v[0xf] = borrow;
            break;
          }
          case 0x6: {
            const lsb = this.v[x] & 0x1;
            this.v[x] = this.v[x] >> 1;
            this.v[0xf] = lsb;
            break;
          }
          case 0x7: {
            const borrow = this.v[y] >= this.v[x] ? 1 : 0;
            this.v[x] = (this.v[y] - this.v[x]) & 0xff;
            this.v[0xf] = borrow;
            break;
          }
          case 0xe: {
            const msb = (this.v[x] & 0x80) >> 7;
            this.v[x] = (this.v[x] << 1) & 0xff;
            this.v[0xf] = msb;
            break;
          }
        }
        break;
      case 0x9000:
        if (n === 0 && this.v[x] !== this.v[y]) this.pc += 2;
        break;
      case 0xa000:
        this.i = nnn;
        break;
      case 0xb000:
        this.pc = nnn + this.v[0];
        break;
      case 0xc000:
        this.v[x] = Math.floor(Math.random() * 256) & nn;
        break;
      case 0xd000: {
        const vx = this.v[x] % 64;
        const vy = this.v[y] % 32;
        this.v[0xf] = 0;
        for (let row = 0; row < n; row++) {
          const py = vy + row;
          if (py >= 32) break;
          const spriteByte = this.memory[(this.i + row) & 0xfff];
          for (let col = 0; col < 8; col++) {
            const px = vx + col;
            if (px >= 64) break;
            if ((spriteByte & (0x80 >> col)) !== 0) {
              const idx = py * 64 + px;
              if (this.display[idx] === 1) {
                this.v[0xf] = 1;
              }
              this.display[idx] ^= 1;
            }
          }
        }
        this.drawFlag = true;
        break;
      }
      case 0xe000:
        if (nn === 0x9e) {
          if (this.keypad[this.v[x] & 0x0f]) this.pc += 2;
        } else if (nn === 0xa1) {
          if (!this.keypad[this.v[x] & 0x0f]) this.pc += 2;
        }
        break;
      case 0xf000:
        switch (nn) {
          case 0x07:
            this.v[x] = this.delayTimer;
            break;
          case 0x0a:
            this.waitingKeyReg = x;
            break;
          case 0x15:
            this.delayTimer = this.v[x];
            break;
          case 0x18:
            this.soundTimer = this.v[x];
            break;
          case 0x1e:
            this.i = (this.i + this.v[x]) & 0xfff;
            break;
          case 0x29:
            this.i = 0x50 + (this.v[x] & 0x0f) * 5;
            break;
          case 0x33: {
            const val = this.v[x];
            this.memory[this.i & 0xfff] = Math.floor(val / 100);
            this.memory[(this.i + 1) & 0xfff] = Math.floor((val % 100) / 10);
            this.memory[(this.i + 2) & 0xfff] = val % 10;
            break;
          }
          case 0x55:
            for (let r = 0; r <= x; r++) {
              this.memory[(this.i + r) & 0xfff] = this.v[r];
            }
            break;
          case 0x65:
            for (let r = 0; r <= x; r++) {
              this.v[r] = this.memory[(this.i + r) & 0xfff];
            }
            break;
        }
        break;
    }
  }

  public serialize(): Chip8Snapshot {
    return {
      memory: Array.from(this.memory),
      v: Array.from(this.v),
      i: this.i,
      pc: this.pc,
      stack: Array.from(this.stack),
      sp: this.sp,
      delayTimer: this.delayTimer,
      soundTimer: this.soundTimer,
      display: Array.from(this.display),
    };
  }

  public deserialize(snap: Chip8Snapshot) {
    this.memory.set(snap.memory);
    this.v.set(snap.v);
    this.i = snap.i;
    this.pc = snap.pc;
    this.stack.set(snap.stack);
    this.sp = snap.sp;
    this.delayTimer = snap.delayTimer;
    this.soundTimer = snap.soundTimer;
    this.display.set(snap.display);
    this.waitingKeyReg = null;
    this.drawFlag = true;
  }
}

// Tiny label-resolving CHIP-8 ROM builder for clean, authentic built-in binary ROMs
type Chip8Op =
  | { op: 'CLS' }
  | { op: 'RET' }
  | { op: 'JMP'; label: string }
  | { op: 'CALL'; label: string }
  | { op: 'SE'; x: number; nn: number }
  | { op: 'SNE'; x: number; nn: number }
  | { op: 'SEV'; x: number; y: number }
  | { op: 'LD'; x: number; nn: number }
  | { op: 'ADD'; x: number; nn: number }
  | { op: 'MOV'; x: number; y: number }
  | { op: 'ADDV'; x: number; y: number }
  | { op: 'SUBV'; x: number; y: number }
  | { op: 'RND'; x: number; nn: number }
  | { op: 'LDI'; label: string }
  | { op: 'DRW'; x: number; y: number; n: number }
  | { op: 'SKP'; x: number }
  | { op: 'SKNP'; x: number }
  | { op: 'GDT'; x: number }
  | { op: 'SDT'; x: number }
  | { op: 'SST'; x: number }
  | { op: 'ADDI'; x: number }
  | { op: 'FONT'; x: number }
  | { op: 'BCD'; x: number }
  | { op: 'STR'; x: number }
  | { op: 'LDR'; x: number }
  | { op: 'LABEL'; name: string }
  | { op: 'DATA'; bytes: number[] };

function assembleChip8(program: Chip8Op[]): Uint8Array {
  const labels = new Map<string, number>();
  let addr = 0x200;
  for (const item of program) {
    if (item.op === 'LABEL') {
      labels.set(item.name, addr);
    } else if (item.op === 'DATA') {
      addr += item.bytes.length;
    } else {
      addr += 2;
    }
  }

  const out: number[] = [];
  const emit = (word: number) => {
    out.push((word >> 8) & 0xff, word & 0xff);
  };
  const resolve = (name: string): number => {
    const val = labels.get(name);
    if (val === undefined) throw new Error(`Missing CHIP-8 label: ${name}`);
    return val;
  };

  for (const item of program) {
    switch (item.op) {
      case 'LABEL':
        break;
      case 'DATA':
        out.push(...item.bytes);
        break;
      case 'CLS':
        emit(0x00e0);
        break;
      case 'RET':
        emit(0x00ee);
        break;
      case 'JMP':
        emit(0x1000 | resolve(item.label));
        break;
      case 'CALL':
        emit(0x2000 | resolve(item.label));
        break;
      case 'SE':
        emit(0x3000 | (item.x << 8) | (item.nn & 0xff));
        break;
      case 'SNE':
        emit(0x4000 | (item.x << 8) | (item.nn & 0xff));
        break;
      case 'SEV':
        emit(0x5000 | (item.x << 8) | (item.y << 4));
        break;
      case 'LD':
        emit(0x6000 | (item.x << 8) | (item.nn & 0xff));
        break;
      case 'ADD':
        emit(0x7000 | (item.x << 8) | (item.nn & 0xff));
        break;
      case 'MOV':
        emit(0x8000 | (item.x << 8) | (item.y << 4));
        break;
      case 'ADDV':
        emit(0x8004 | (item.x << 8) | (item.y << 4));
        break;
      case 'SUBV':
        emit(0x8005 | (item.x << 8) | (item.y << 4));
        break;
      case 'RND':
        emit(0xc000 | (item.x << 8) | (item.nn & 0xff));
        break;
      case 'LDI':
        emit(0xa000 | resolve(item.label));
        break;
      case 'DRW':
        emit(0xd000 | (item.x << 8) | (item.y << 4) | (item.n & 0xf));
        break;
      case 'SKP':
        emit(0xe09e | (item.x << 8));
        break;
      case 'SKNP':
        emit(0xe0a1 | (item.x << 8));
        break;
      case 'GDT':
        emit(0xf007 | (item.x << 8));
        break;
      case 'SDT':
        emit(0xf015 | (item.x << 8));
        break;
      case 'SST':
        emit(0xf018 | (item.x << 8));
        break;
      case 'ADDI':
        emit(0xf01e | (item.x << 8));
        break;
      case 'FONT':
        emit(0xf029 | (item.x << 8));
        break;
      case 'BCD':
        emit(0xf033 | (item.x << 8));
        break;
      case 'STR':
        emit(0xf055 | (item.x << 8));
        break;
      case 'LDR':
        emit(0xf065 | (item.x << 8));
        break;
    }
  }
  return new Uint8Array(out);
}

// 1. Built-in CHIP-8 Pong ROM (Player vs CPU AI, uses W/S or Arrow Up/Down mapped to key 1 / 4)
const PONG_ROM = assembleChip8([
  // Registers: V0=P1_X(2), V1=P1_Y(12), V2=P2_X(61), V3=P2_Y(12)
  // V4=BallX, V5=BallY, V6=DX, V7=DY, V8=Score1, V9=Score2, VA-VE=scratch
  { op: 'LD', x: 8, nn: 0 },
  { op: 'LD', x: 9, nn: 0 },

  { op: 'LABEL', name: 'RESET_ROUND' },
  { op: 'CLS' },
  { op: 'LD', x: 0, nn: 2 },
  { op: 'LD', x: 1, nn: 13 },
  { op: 'LD', x: 2, nn: 61 },
  { op: 'LD', x: 3, nn: 13 },
  { op: 'LD', x: 4, nn: 31 },
  { op: 'RND', x: 5, nn: 15 },
  { op: 'ADD', x: 5, nn: 8 },
  { op: 'LD', x: 6, nn: 1 },
  { op: 'LD', x: 7, nn: 1 },

  // Draw initial paddles & ball & scores
  { op: 'CALL', label: 'DRAW_SCORES' },
  { op: 'LDI', label: 'PADDLE_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 6 },
  { op: 'DRW', x: 2, y: 3, n: 6 },
  { op: 'LDI', label: 'BALL_SPR' },
  { op: 'DRW', x: 4, y: 5, n: 1 },

  { op: 'LABEL', name: 'LOOP' },
  // Frame timer pace (2 ticks = 30fps smooth pong)
  { op: 'LD', x: 10, nn: 2 },
  { op: 'SDT', x: 10 },
  { op: 'LABEL', name: 'WAIT_DT' },
  { op: 'GDT', x: 10 },
  { op: 'SE', x: 10, nn: 0 },
  { op: 'JMP', label: 'WAIT_DT' },

  // Erase paddles & ball
  { op: 'LDI', label: 'PADDLE_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 6 },
  { op: 'DRW', x: 2, y: 3, n: 6 },
  { op: 'LDI', label: 'BALL_SPR' },
  { op: 'DRW', x: 4, y: 5, n: 1 },

  // Player 1 Input: Key 1 (Up) or Key 4 (Down)
  { op: 'LD', x: 10, nn: 1 },
  { op: 'SKNP', x: 10 },
  { op: 'JMP', label: 'P1_UP' },
  { op: 'JMP', label: 'CHK_P1_DOWN' },
  { op: 'LABEL', name: 'P1_UP' },
  { op: 'SE', x: 1, nn: 0 },
  { op: 'ADD', x: 1, nn: 255 },

  { op: 'LABEL', name: 'CHK_P1_DOWN' },
  { op: 'LD', x: 10, nn: 4 },
  { op: 'SKNP', x: 10 },
  { op: 'JMP', label: 'P1_DOWN' },
  { op: 'JMP', label: 'CPU_AI' },
  { op: 'LABEL', name: 'P1_DOWN' },
  { op: 'SE', x: 1, nn: 26 },
  { op: 'ADD', x: 1, nn: 1 },

  // CPU AI on Paddle 2 tracks BallY
  { op: 'LABEL', name: 'CPU_AI' },
  { op: 'MOV', x: 10, y: 3 },
  { op: 'ADD', x: 10, nn: 2 },
  { op: 'MOV', x: 11, y: 5 },
  { op: 'SUBV', x: 11, y: 10 }, // VF=1 if BallY >= P2_center
  { op: 'SE', x: 15, nn: 0 },
  { op: 'JMP', label: 'CPU_DOWN' },
  { op: 'SE', x: 3, nn: 0 },
  { op: 'ADD', x: 3, nn: 255 },
  { op: 'JMP', label: 'MOVE_BALL' },
  { op: 'LABEL', name: 'CPU_DOWN' },
  { op: 'SE', x: 3, nn: 26 },
  { op: 'ADD', x: 3, nn: 1 },

  // Move ball
  { op: 'LABEL', name: 'MOVE_BALL' },
  { op: 'ADDV', x: 4, y: 6 },
  { op: 'ADDV', x: 5, y: 7 },

  // Top/bottom bounce
  { op: 'SNE', x: 5, nn: 0 },
  { op: 'LD', x: 7, nn: 1 },
  { op: 'SNE', x: 5, nn: 31 },
  { op: 'LD', x: 7, nn: 255 },

  // Draw paddles before ball so collision works via VF!
  { op: 'LDI', label: 'PADDLE_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 6 },
  { op: 'DRW', x: 2, y: 3, n: 6 },
  { op: 'LDI', label: 'BALL_SPR' },
  { op: 'DRW', x: 4, y: 5, n: 1 },

  // Check paddle collision (VF==1)
  { op: 'SE', x: 15, nn: 1 },
  { op: 'JMP', label: 'CHK_GOAL' },
  // Bounce DX
  { op: 'LD', x: 10, nn: 4 },
  { op: 'SST', x: 10 },
  { op: 'SNE', x: 6, nn: 1 },
  { op: 'JMP', label: 'SET_DX_NEG' },
  { op: 'LD', x: 6, nn: 1 },
  { op: 'JMP', label: 'LOOP' },
  { op: 'LABEL', name: 'SET_DX_NEG' },
  { op: 'LD', x: 6, nn: 255 },
  { op: 'JMP', label: 'LOOP' },

  // Check goal left/right
  { op: 'LABEL', name: 'CHK_GOAL' },
  { op: 'SE', x: 4, nn: 0 },
  { op: 'JMP', label: 'CHK_RIGHT_GOAL' },
  { op: 'ADD', x: 9, nn: 1 },
  { op: 'LD', x: 10, nn: 10 },
  { op: 'SST', x: 10 },
  { op: 'SE', x: 9, nn: 9 },
  { op: 'JMP', label: 'RESET_ROUND' },
  { op: 'LD', x: 8, nn: 0 },
  { op: 'LD', x: 9, nn: 0 },
  { op: 'JMP', label: 'RESET_ROUND' },

  { op: 'LABEL', name: 'CHK_RIGHT_GOAL' },
  { op: 'SE', x: 4, nn: 63 },
  { op: 'JMP', label: 'LOOP' },
  { op: 'ADD', x: 8, nn: 1 },
  { op: 'LD', x: 10, nn: 10 },
  { op: 'SST', x: 10 },
  { op: 'SE', x: 8, nn: 9 },
  { op: 'JMP', label: 'RESET_ROUND' },
  { op: 'LD', x: 8, nn: 0 },
  { op: 'LD', x: 9, nn: 0 },
  { op: 'JMP', label: 'RESET_ROUND' },

  { op: 'LABEL', name: 'DRAW_SCORES' },
  { op: 'LD', x: 10, nn: 24 },
  { op: 'LD', x: 11, nn: 1 },
  { op: 'FONT', x: 8 },
  { op: 'DRW', x: 10, y: 11, n: 5 },
  { op: 'LD', x: 10, nn: 36 },
  { op: 'FONT', x: 9 },
  { op: 'DRW', x: 10, y: 11, n: 5 },
  { op: 'RET' },

  { op: 'LABEL', name: 'PADDLE_SPR' },
  { op: 'DATA', bytes: [0x80, 0x80, 0x80, 0x80, 0x80, 0x80] },
  { op: 'LABEL', name: 'BALL_SPR' },
  { op: 'DATA', bytes: [0x80] },
]);

// 2. Built-in CHIP-8 Star Dodge ROM (Move ship left/right with Q/E or Left/Right mapped to key 4 / 6)
const STAR_DODGE_ROM = assembleChip8([
  { op: 'CLS' },
  // V0=ShipX(28), V1=ShipY(26), V2=ObsX, V3=ObsY, V4=Score
  { op: 'LD', x: 0, nn: 28 },
  { op: 'LD', x: 1, nn: 26 },
  { op: 'RND', x: 2, nn: 55 },
  { op: 'ADD', x: 2, nn: 4 },
  { op: 'LD', x: 3, nn: 0 },
  { op: 'LD', x: 4, nn: 0 },

  { op: 'LDI', label: 'SHIP_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 4 },
  { op: 'LDI', label: 'METEOR_SPR' },
  { op: 'DRW', x: 2, y: 3, n: 4 },

  { op: 'LABEL', name: 'MAIN' },
  { op: 'LD', x: 10, nn: 2 },
  { op: 'SDT', x: 10 },
  { op: 'LABEL', name: 'WAIT' },
  { op: 'GDT', x: 10 },
  { op: 'SE', x: 10, nn: 0 },
  { op: 'JMP', label: 'WAIT' },

  // Erase ship & meteor
  { op: 'LDI', label: 'SHIP_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 4 },
  { op: 'LDI', label: 'METEOR_SPR' },
  { op: 'DRW', x: 2, y: 3, n: 4 },

  // Input Left (key 4) / Right (key 6)
  { op: 'LD', x: 10, nn: 4 },
  { op: 'SKNP', x: 10 },
  { op: 'JMP', label: 'MOVE_LEFT' },
  { op: 'JMP', label: 'CHK_RIGHT' },
  { op: 'LABEL', name: 'MOVE_LEFT' },
  { op: 'SE', x: 0, nn: 1 },
  { op: 'ADD', x: 0, nn: 254 },

  { op: 'LABEL', name: 'CHK_RIGHT' },
  { op: 'LD', x: 10, nn: 6 },
  { op: 'SKNP', x: 10 },
  { op: 'JMP', label: 'MOVE_RIGHT' },
  { op: 'JMP', label: 'STEP_METEOR' },
  { op: 'LABEL', name: 'MOVE_RIGHT' },
  { op: 'SE', x: 0, nn: 55 },
  { op: 'ADD', x: 0, nn: 2 },

  { op: 'LABEL', name: 'STEP_METEOR' },
  { op: 'ADD', x: 3, nn: 1 },
  { op: 'SNE', x: 3, nn: 31 },
  { op: 'JMP', label: 'RESPAWN_METEOR' },
  { op: 'JMP', label: 'DRAW_ALL' },

  { op: 'LABEL', name: 'RESPAWN_METEOR' },
  { op: 'LD', x: 3, nn: 0 },
  { op: 'RND', x: 2, nn: 55 },
  { op: 'ADD', x: 2, nn: 4 },
  { op: 'ADD', x: 4, nn: 1 },
  { op: 'LD', x: 10, nn: 3 },
  { op: 'SST', x: 10 },

  { op: 'LABEL', name: 'DRAW_ALL' },
  { op: 'LDI', label: 'SHIP_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 4 },
  { op: 'LDI', label: 'METEOR_SPR' },
  { op: 'DRW', x: 2, y: 3, n: 4 },

  // Collision check
  { op: 'SE', x: 15, nn: 1 },
  { op: 'JMP', label: 'MAIN' },

  // Hit -> beep & restart
  { op: 'LD', x: 10, nn: 18 },
  { op: 'SST', x: 10 },
  { op: 'CLS' },
  { op: 'LD', x: 0, nn: 28 },
  { op: 'LD', x: 3, nn: 0 },
  { op: 'RND', x: 2, nn: 55 },
  { op: 'ADD', x: 2, nn: 4 },
  { op: 'LDI', label: 'SHIP_SPR' },
  { op: 'DRW', x: 0, y: 1, n: 4 },
  { op: 'LDI', label: 'METEOR_SPR' },
  { op: 'DRW', x: 2, y: 3, n: 4 },
  { op: 'JMP', label: 'MAIN' },

  { op: 'LABEL', name: 'SHIP_SPR' },
  { op: 'DATA', bytes: [0x18, 0x3c, 0x7e, 0xdb] },
  { op: 'LABEL', name: 'METEOR_SPR' },
  { op: 'DATA', bytes: [0x7e, 0xff, 0xff, 0x7e] },
]);

export interface BuiltinChip8Rom {
  id: string;
  title: string;
  description: string;
  controlsHint: string;
  bytes: Uint8Array;
}

export const BUILTIN_CHIP8_ROMS: BuiltinChip8Rom[] = [
  {
    id: 'chip8-pong',
    title: 'CHIP-8 퐁 (Pong 1972)',
    description: '오리지널 CHIP-8 기계어로 작성된 클래식 탁구 게임입니다. 상/하 방향키로 AI 패들과 대결하세요.',
    controlsHint: '↑ / ↓ (패들 이동)',
    bytes: PONG_ROM,
  },
  {
    id: 'chip8-dodge',
    title: 'CHIP-8 스타 닷지 (Star Dodge)',
    description: '낙하하는 운석을 피해 우주선을 좌우로 조종하는 CHIP-8 아케이드 홈브류 롬입니다.',
    controlsHint: '← / → (우주선 좌우 이동)',
    bytes: STAR_DODGE_ROM,
  },
];
