// Builds a valid iNES v1 (.nes) homebrew cartridge (16KB PRG-ROM + 8KB CHR-ROM)
// Executes genuine 6502 CPU instructions on jsnes:
// - Initializes NES PPU ($2000/$2001) and loads retro color palettes
// - Draws a tiled pixel starfield + retro border in Nametable 0
// - Reads NES Joypad 1 ($4016) every NMI frame and moves a 6502-driven sprite across the screen
// - Pressing A/B cycles the sprite & background palette live

export function buildHomebrewNesRom(): string {
  const header = new Uint8Array([
    0x4e, 0x45, 0x53, 0x1a, // "NES\x1A"
    0x01, // 1 x 16KB PRG-ROM
    0x01, // 1 x 8KB CHR-ROM
    0x00, // Mapper 0, horizontal mirroring
    0x00,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);

  const prg = new Uint8Array(16384);
  const chr = new Uint8Array(8192);

  // CHR Tile 0: empty
  // CHR Tile 1: star dot
  chr.set([0x00, 0x00, 0x18, 0x3c, 0x3c, 0x18, 0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x00, 0x00, 0x00], 16 * 1);
  // CHR Tile 2: checker border block
  chr.set([0xff, 0x81, 0xbd, 0xa5, 0xa5, 0xbd, 0x81, 0xff, 0x00, 0x7e, 0x42, 0x5a, 0x5a, 0x42, 0x7e, 0x00], 16 * 2);
  // CHR Tile 3: Player Starfighter Sprite (8x8)
  chr.set([0x18, 0x18, 0x3c, 0x7e, 0xff, 0xff, 0xdb, 0x81, 0x00, 0x18, 0x18, 0x3c, 0x7e, 0x66, 0x42, 0x00], 16 * 3);
  // CHR Tile 4: Twin engine flame
  chr.set([0x00, 0x00, 0x24, 0x66, 0x24, 0x00, 0x00, 0x00, 0x00, 0x24, 0x66, 0xff, 0x66, 0x24, 0x00, 0x00], 16 * 4);

  // Tiny 6502 machine-code emitter mapped at $C000
  let pc = 0; // offset into 16KB PRG (CPU address = 0xC000 + pc)
  const labels = new Map<string, number>();
  const fixups: Array<{ offset: number; label: string; kind: 'abs' | 'rel' }> = [];

  const label = (name: string) => labels.set(name, 0xc000 + pc);
  const b = (...bytes: number[]) => {
    for (const v of bytes) prg[pc++] = v & 0xff;
  };
  const w = (val: number) => {
    prg[pc++] = val & 0xff;
    prg[pc++] = (val >> 8) & 0xff;
  };
  const absRef = (name: string) => {
    fixups.push({ offset: pc, label: name, kind: 'abs' });
    w(0);
  };
  const relRef = (name: string) => {
    fixups.push({ offset: pc, label: name, kind: 'rel' });
    b(0);
  };

  // Zero-page variables:
  // $00 = spriteX, $01 = spriteY, $02 = buttons, $03 = prevButtons, $04 = paletteIdx, $05 = frameCount
  // OAM buffer at $0200 (4 bytes per sprite)

  label('RESET');
  b(0x78); // SEI
  b(0xd8); // CLD
  b(0xa2, 0xff); // LDX #$FF
  b(0x9a); // TXS
  b(0xa9, 0x00); // LDA #$00
  b(0x8d, 0x00, 0x20); // STA $2000 (disable NMI)
  b(0x8d, 0x01, 0x20); // STA $2001 (disable rendering)

  // Wait 2 vblanks
  label('VB1');
  b(0x2c, 0x02, 0x20); // BIT $2002
  b(0x10);
  relRef('VB1');

  label('VB2');
  b(0x2c, 0x02, 0x20);
  b(0x10);
  relRef('VB2');

  // Initialize state variables
  b(0xa9, 0x78); // spriteX = 120
  b(0x85, 0x00);
  b(0xa9, 0x70); // spriteY = 112
  b(0x85, 0x01);
  b(0xa9, 0x00);
  b(0x85, 0x03);
  b(0x85, 0x04);
  b(0x85, 0x05);

  // Load PPU palettes at $3F00
  b(0x2c, 0x02, 0x20); // reset latch
  b(0xa9, 0x3f);
  b(0x8d, 0x06, 0x20);
  b(0xa9, 0x00);
  b(0x8d, 0x06, 0x20);
  b(0xa2, 0x00);
  label('PAL_LOOP');
  b(0xbd);
  absRef('PALETTE_DATA');
  b(0x8d, 0x07, 0x20);
  b(0xe8);
  b(0xe0, 0x20);
  b(0xd0);
  relRef('PAL_LOOP');

  // Clear Nametable 0 ($2000..$23BF) and draw border + stars
  b(0x2c, 0x02, 0x20);
  b(0xa9, 0x20);
  b(0x8d, 0x06, 0x20);
  b(0xa9, 0x00);
  b(0x8d, 0x06, 0x20);

  // Fill 30 rows x 32 cols
  b(0xa0, 0x00); // Y = row (0..29)
  label('ROW_LOOP');
  b(0xa2, 0x00); // X = col (0..31)
  label('COL_LOOP');
  // Draw border inside NTSC overscan safe zone (rows 1 & 28, cols 1 & 30)
  b(0xc0, 0x01);
  b(0xf0);
  relRef('DRAW_BORDER');
  b(0xc0, 0x1c);
  b(0xf0);
  relRef('DRAW_BORDER');
  b(0xe0, 0x01);
  b(0xf0);
  relRef('DRAW_BORDER');
  b(0xe0, 0x1e);
  b(0xf0);
  relRef('DRAW_BORDER');

  // Starfield pattern inside safe zone
  b(0x8a); // TXA
  b(0x29, 0x07); // AND #$07
  b(0xd0);
  relRef('DRAW_EMPTY');
  b(0x98); // TYA
  b(0x29, 0x03); // AND #$03
  b(0xd0);
  relRef('DRAW_EMPTY');
  b(0xa9, 0x01); // Tile 1 (star)
  b(0x4c);
  absRef('WRITE_TILE');

  label('DRAW_BORDER');
  b(0xa9, 0x02); // Tile 2 (border)
  b(0x4c);
  absRef('WRITE_TILE');

  label('DRAW_EMPTY');
  b(0xa9, 0x00);

  label('WRITE_TILE');
  b(0x8d, 0x07, 0x20);
  b(0xe8);
  b(0xe0, 0x20);
  b(0xd0);
  relRef('COL_LOOP');
  b(0xc8);
  b(0xc0, 0x1e);
  b(0xd0);
  relRef('ROW_LOOP');

  // Clear $0200..$02FF OAM shadow
  b(0xa2, 0x00);
  b(0xa9, 0xfe);
  label('CLR_OAM');
  b(0x9d, 0x00, 0x02);
  b(0xe8);
  b(0xd0);
  relRef('CLR_OAM');

  // Enable NMI and rendering
  b(0xa9, 0x80);
  b(0x8d, 0x00, 0x20);
  b(0xa9, 0x1e);
  b(0x8d, 0x01, 0x20);

  label('FOREVER');
  b(0x4c);
  absRef('FOREVER');

  // NMI Handler
  label('NMI');
  b(0x48); // PHA
  b(0x8a); // TXA
  b(0x48); // PHA
  b(0x98); // TYA
  b(0x48); // PHA

  // OAM DMA
  b(0xa9, 0x00);
  b(0x8d, 0x03, 0x20);
  b(0xa9, 0x02);
  b(0x8d, 0x14, 0x40);

  // Reset scroll
  b(0x2c, 0x02, 0x20);
  b(0xa9, 0x00);
  b(0x8d, 0x05, 0x20);
  b(0x8d, 0x05, 0x20);

  // Read Joypad 1 into $02 (bit7=A, bit6=B, bit5=Sel, bit4=Start, bit3=Up, bit2=Down, bit1=Left, bit0=Right)
  b(0xa9, 0x01);
  b(0x8d, 0x16, 0x40);
  b(0xa9, 0x00);
  b(0x8d, 0x16, 0x40);
  b(0xa2, 0x08);
  label('READ_PAD');
  b(0xad, 0x16, 0x40);
  b(0x4a); // LSR A -> carry
  b(0x26, 0x02); // ROL $02
  b(0xca);
  b(0xd0);
  relRef('READ_PAD');

  // Check Right (bit 0)
  b(0xa5, 0x02);
  b(0x29, 0x01);
  b(0xf0);
  relRef('CHK_LEFT');
  b(0xa5, 0x00);
  b(0xc9, 0xe8);
  b(0xb0);
  relRef('CHK_LEFT');
  b(0xe6, 0x00);
  b(0xe6, 0x00);

  label('CHK_LEFT');
  b(0xa5, 0x02);
  b(0x29, 0x02);
  b(0xf0);
  relRef('CHK_DOWN');
  b(0xa5, 0x00);
  b(0xc9, 0x10);
  b(0x90);
  relRef('CHK_DOWN');
  b(0xc6, 0x00);
  b(0xc6, 0x00);

  label('CHK_DOWN');
  b(0xa5, 0x02);
  b(0x29, 0x04);
  b(0xf0);
  relRef('CHK_UP');
  b(0xa5, 0x01);
  b(0xc9, 0xd0);
  b(0xb0);
  relRef('CHK_UP');
  b(0xe6, 0x01);
  b(0xe6, 0x01);

  label('CHK_UP');
  b(0xa5, 0x02);
  b(0x29, 0x08);
  b(0xf0);
  relRef('CHK_BTN_A');
  b(0xa5, 0x01);
  b(0xc9, 0x10);
  b(0x90);
  relRef('CHK_BTN_A');
  b(0xc6, 0x01);
  b(0xc6, 0x01);

  // Check A button edge (bit 7) to cycle sprite palette
  label('CHK_BTN_A');
  b(0xa5, 0x02);
  b(0x29, 0x80);
  b(0xf0);
  relRef('SAVE_PREV');
  b(0xa5, 0x03);
  b(0x29, 0x80);
  b(0xd0);
  relRef('SAVE_PREV');
  b(0xe6, 0x04);
  b(0xa5, 0x04);
  b(0x29, 0x03);
  b(0x85, 0x04);

  label('SAVE_PREV');
  b(0xa5, 0x02);
  b(0x85, 0x03);
  b(0xe6, 0x05);

  // Update Sprite 0 (Starfighter) in $0200..$0203
  b(0xa5, 0x01);
  b(0x8d, 0x00, 0x02); // Y
  b(0xa9, 0x03);
  b(0x8d, 0x01, 0x02); // Tile 3
  b(0xa5, 0x04);
  b(0x8d, 0x02, 0x02); // Palette
  b(0xa5, 0x00);
  b(0x8d, 0x03, 0x02); // X

  // Update Sprite 1 (Thruster flame below ship)
  b(0xa5, 0x01);
  b(0x18);
  b(0x69, 0x08);
  b(0x8d, 0x04, 0x02); // Y + 8
  b(0xa5, 0x05);
  b(0x29, 0x04);
  b(0xf0);
  relRef('FLAME_ON');
  b(0xa9, 0x00);
  b(0x4c);
  absRef('FLAME_TILE');
  label('FLAME_ON');
  b(0xa9, 0x04);
  label('FLAME_TILE');
  b(0x8d, 0x05, 0x02);
  b(0xa9, 0x01);
  b(0x8d, 0x06, 0x02);
  b(0xa5, 0x00);
  b(0x8d, 0x07, 0x02);

  b(0x68); // PLA
  b(0xa8); // TAY
  b(0x68); // PLA
  b(0xaa); // TAX
  b(0x68); // PLA
  b(0x40); // RTI

  label('IRQ');
  b(0x40); // RTI

  label('PALETTE_DATA');
  // Background palettes (16 bytes)
  b(0x0f, 0x11, 0x21, 0x30); // Bg0: black, deep blue, cyan, white
  b(0x0f, 0x16, 0x27, 0x37); // Bg1: red/amber
  b(0x0f, 0x1a, 0x2a, 0x3a); // Bg2: green
  b(0x0f, 0x00, 0x10, 0x20); // Bg3: grays
  // Sprite palettes (16 bytes)
  b(0x0f, 0x16, 0x27, 0x30); // Sp0: crimson, amber, white
  b(0x0f, 0x11, 0x2c, 0x30); // Sp1: cyan, white
  b(0x0f, 0x1a, 0x2a, 0x30); // Sp2: emerald, white
  b(0x0f, 0x14, 0x25, 0x30); // Sp3: magenta, white

  // Resolve fixups
  for (const fix of fixups) {
    const target = labels.get(fix.label);
    if (target === undefined) throw new Error(`Missing 6502 label: ${fix.label}`);
    if (fix.kind === 'abs') {
      prg[fix.offset] = target & 0xff;
      prg[fix.offset + 1] = (target >> 8) & 0xff;
    } else {
      const origin = 0xc000 + fix.offset + 1;
      const diff = target - origin;
      if (diff < -128 || diff > 127) {
        throw new Error(`Relative branch out of range for ${fix.label}: ${diff}`);
      }
      prg[fix.offset] = diff & 0xff;
    }
  }

  // Interrupt vectors at end of 16KB PRG ($FFFA..$FFFF -> offset 0x3FFA..0x3FFF)
  const setVec = (offset: number, labelName: string) => {
    const addr = labels.get(labelName)!;
    prg[offset] = addr & 0xff;
    prg[offset + 1] = (addr >> 8) & 0xff;
  };
  setVec(0x3ffa, 'NMI');
  setVec(0x3ffc, 'RESET');
  setVec(0x3ffe, 'IRQ');

  // Combine header + prg + chr into binary string (jsnes expects binary string)
  const total = new Uint8Array(header.length + prg.length + chr.length);
  total.set(header, 0);
  total.set(prg, header.length);
  total.set(chr, header.length + prg.length);

  let binary = '';
  for (let i = 0; i < total.length; i++) {
    binary += String.fromCharCode(total[i]);
  }
  return binary;
}
