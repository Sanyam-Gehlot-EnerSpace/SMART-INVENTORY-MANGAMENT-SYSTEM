// Code 128 Set B bar patterns (ISO/IEC 15417), index 0..106.
// Each string encodes 6 alternating bar/space module widths (Stop = 7 widths).
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
] as const;

const START_CODE_B = 104;
const STOP_CODE = 106;

export interface BarcodeBars {
  bars: Array<{ x: number; width: number }>;
  totalModules: number;
  text: string;
}

export function encodeCode128B(rawValue: string): BarcodeBars {
  const safeText = rawValue
    .trim()
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join('');

  const text = safeText || 'SKU';
  const symbols: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    symbols.push(val);
    checksum += val * (i + 1);
  }
  symbols.push(checksum % 103);
  symbols.push(STOP_CODE);

  const bars: Array<{ x: number; width: number }> = [];
  let cursor = 4; // Quiet zone modules

  for (const sym of symbols) {
    const pattern = CODE128_PATTERNS[sym] ?? CODE128_PATTERNS[0];
    for (let idx = 0; idx < pattern.length; idx++) {
      const w = Number(pattern[idx]!);
      if (idx % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  return {
    bars,
    totalModules: cursor + 4,
    text,
  };
}
