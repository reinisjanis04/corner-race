// src/gameUtils.js (v3)
export const BOARD_SIZE = 8;
export const FILES = "abcdefgh";

export function inBounds(r, c) {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

/** rules_version = 1 (current default setup) */
export function createInitialBoardV1() {
  const board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null)
  );

  // Black top-left 3x3
  let id = 1;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      board[r][c] = { id: `B${id++}`, color: "black" };
    }
  }

  // White bottom-right 3x3
  id = 1;
  for (let r = 5; r < 8; r++) {
    for (let c = 5; c < 8; c++) {
      board[r][c] = { id: `W${id++}`, color: "white" };
    }
  }

  return board;
}

export function createInitialBoard() {
  return createInitialBoardV1();
}

export function getInitialBoardForRulesVersion(rulesVersion = 1) {
  switch (Number(rulesVersion)) {
    case 1:
    default:
      return createInitialBoardV1();
  }
}

export function coordToAlgebraic([r, c]) {
  const file = FILES[c] ?? "?";
  const rank = 8 - r;
  return `${file}${rank}`;
}