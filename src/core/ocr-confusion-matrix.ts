// Base58 字符集: 123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz
// 不包含: 0, I, O, l

// OCR 混淆矩陣：每個字符可能被 OCR 誤認為的替代字符
// 包含 Base58 內部的混淆，以及 Base58 外字符（0, I, O, l）被誤讀的情況
export const CONFUSION_MAP: Record<string, string[]> = {
  // 數字混淆
  '1': ['7', 'i', 'J'],
  '2': ['Z', 'z'],
  '3': ['8', 'B', 'E'],
  '5': ['S', 's', '6'],
  '6': ['G', 'b', '5'],
  '7': ['1', 'T'],
  '8': ['B', '3', 'g', '6'],
  '9': ['g', 'q'],

  // 大寫字母混淆
  'A': ['4', 'H'],
  'B': ['8', '3', 'D', 'R'],
  'C': ['G', 'c'],
  'D': ['B', 'P'],
  'E': ['F', '3'],
  'F': ['E', 'P', 'f'],
  'G': ['6', 'C', 'Q'],
  'H': ['N', 'M', 'A'],
  'J': ['1', 'j'],
  'K': ['X', 'k'],
  'L': ['1'],
  'M': ['N', 'W', 'H'],
  'N': ['M', 'H'],
  'P': ['D', 'R', 'p'],
  'Q': ['G', '9', 'q'],
  'R': ['B', 'P', 'K'],
  'S': ['5', 's'],
  'T': ['7', 'Y'],
  'U': ['V', 'u'],
  'V': ['U', 'Y', 'v'],
  'W': ['M', 'w'],
  'X': ['K', 'x'],
  'Y': ['V', 'T', 'y'],
  'Z': ['2', 'z'],

  // 小寫字母混淆
  'a': ['e', 'o'],       // 注意 o 在 Base58 中存在
  'b': ['6', 'd', 'h'],
  'c': ['C', 'e'],
  'd': ['b', 'a'],
  'e': ['a', 'c'],
  'f': ['F', 't'],
  'g': ['9', 'q', '8'],
  'h': ['b', 'n'],
  'i': ['1', 'j'],
  'j': ['J', 'i'],
  'k': ['K', 'x'],
  'm': ['n', 'r'],
  'n': ['m', 'h', 'r'],
  'o': ['a', 'e'],       // o 在 Base58 中存在（不是 O）
  'p': ['P', 'q'],
  'q': ['9', 'g', 'p'],
  'r': ['n', 'v'],
  's': ['S', '5'],
  't': ['f', '7'],
  'u': ['U', 'v'],
  'v': ['V', 'u', 'y'],
  'w': ['W', 'v'],
  'x': ['X', 'k'],
  'y': ['Y', 'v'],
  'z': ['Z', '2'],
};

// 非 Base58 字符映射到最可能的 Base58 字符
// 這些字符不在 Base58 中但可能被 OCR 辨識出
export const NON_BASE58_MAP: Record<string, string[]> = {
  '0': ['o', 'D', 'Q', '9'],    // 0 → o (最像), D, Q
  'O': ['o', 'D', 'Q', '9'],    // O → o, D, Q
  'I': ['1', 'i', 'J'],          // I → 1, i
  'l': ['1', 'i', 'J'],          // l → 1, i
};

export function getConfusionCandidates(ch: string): string[] {
  // 先檢查非 Base58 字符
  if (NON_BASE58_MAP[ch]) {
    return NON_BASE58_MAP[ch];
  }
  return CONFUSION_MAP[ch] || [];
}

export function isConfusionPair(from: string, to: string): boolean {
  const candidates = getConfusionCandidates(from);
  return candidates.includes(to);
}
