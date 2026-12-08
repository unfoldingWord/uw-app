const startOfImage = [0xff, 0xd8];
const jfifHeader = [
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
];
const quantizationMarker = [0xff, 0xdb, 0x00, 0x43, 0x00];
const eightByEightGrey = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x08, 0x00, 0x08, 0x01, 0x01, 0x11, 0x00];
const singleCodeTable = (tableClass: number) => [
  0xff,
  0xc4,
  0x00,
  0x14,
  tableClass,
  0x01,
  ...new Array<number>(15).fill(0),
  0x00,
];
const startOfScan = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
const flatBlock = [0x3f];
const endOfImage = [0xff, 0xd9];
const quantizationSteps = 64;

export function greyJpeg(variant: number): Uint8Array {
  const table = new Array<number>(quantizationSteps).fill(1);
  table[0] = 1 + (variant % 250);
  return Uint8Array.from([
    ...startOfImage,
    ...jfifHeader,
    ...quantizationMarker,
    ...table,
    ...eightByEightGrey,
    ...singleCodeTable(0x00),
    ...singleCodeTable(0x10),
    ...startOfScan,
    ...flatBlock,
    ...endOfImage,
  ]);
}

const fileTypeBox = [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20];
const compatibleBrands = [0x00, 0x00, 0x02, 0x00, 0x4d, 0x34, 0x41, 0x20, 0x69, 0x73, 0x6f, 0x6d];

export function silentM4a(seconds: number): Uint8Array {
  const freeBox = [
    0x00,
    0x00,
    0x00,
    0x08 + seconds,
    0x66,
    0x72,
    0x65,
    0x65,
    ...new Array<number>(seconds).fill(0),
  ];
  return Uint8Array.from([...fileTypeBox, ...compatibleBrands, ...freeBox]);
}

const riff = [0x52, 0x49, 0x46, 0x46];
const webpLossless = [0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c];
const losslessSignature = 0x2f;
const literalBits = 8;

type Bits = { readonly bytes: number[]; used: number };

function pushBits(bits: Bits, value: number, count: number): void {
  for (let bit = 0; bit < count; bit += 1) {
    if (bits.used % 8 === 0) {
      bits.bytes.push(0);
    }
    const last = bits.bytes.length - 1;
    bits.bytes[last] = (bits.bytes[last] ?? 0) | (((value >> bit) & 1) << (bits.used % 8));
    bits.used += 1;
  }
}

function pushOneSymbolCode(bits: Bits, symbol: number | undefined): void {
  pushBits(bits, 1, 1);
  pushBits(bits, 0, 1);
  if (symbol === undefined) {
    pushBits(bits, 0, 1);
    pushBits(bits, 0, 1);
    return;
  }
  pushBits(bits, 1, 1);
  pushBits(bits, symbol & 0xff, literalBits);
}

function littleEndian(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
}

export function colourWebp(red: number, green: number, blue: number): Uint8Array {
  const bits: Bits = { bytes: [], used: 0 };
  pushBits(bits, 0, 14);
  pushBits(bits, 0, 14);
  pushBits(bits, 0, 1);
  pushBits(bits, 0, 3);
  pushBits(bits, 0, 1);
  pushBits(bits, 0, 1);
  pushBits(bits, 0, 1);
  pushOneSymbolCode(bits, green);
  pushOneSymbolCode(bits, red);
  pushOneSymbolCode(bits, blue);
  pushOneSymbolCode(bits, 0xff);
  pushOneSymbolCode(bits, undefined);
  const data = [losslessSignature, ...bits.bytes];
  const padded = data.length % 2 === 0 ? data : [...data, 0];
  return Uint8Array.from([
    ...riff,
    ...littleEndian(webpLossless.length + 4 + padded.length),
    ...webpLossless,
    ...littleEndian(data.length),
    ...padded,
  ]);
}
