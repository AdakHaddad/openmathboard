// OpenMathBoard v3 — History (Undo/Redo) — scene-based
import {
  getBoard, setBoard,
  getHistoryStack, setHistoryStack,
  getHistoryIndex, setHistoryIndex,
  getSelectedObjectIds, setSelectedObjectIds,
} from './scene.js';
import { redrawCanvas } from '../canvas/renderer.js';
import { scheduleSave } from './persistence.js';

export const HISTORY_MAX_ENTRIES = 100;
export const HISTORY_MAX_BYTES = 16 * 1024 * 1024;

function entryBytes(entry) {
  return entry.bytes || JSON.stringify(entry.board).length * 2;
}

function enforceHistoryBudget(entries) {
  let bytes = entries.reduce((total, entry) => total + entryBytes(entry), 0);
  while (entries.length > 1 && (entries.length > HISTORY_MAX_ENTRIES || bytes > HISTORY_MAX_BYTES)) {
    bytes -= entryBytes(entries.shift());
  }
  return entries;
}

export function saveToHistory() {
  const stack = getHistoryStack();
  const idx = getHistoryIndex();

  // Remove any redo states
  const trimmed = stack.slice(0, idx + 1);

  // Deep clone the board for snapshot
  const board = getBoard();
  const snapshot = structuredClone(board);
  const current = trimmed[trimmed.length - 1]?.board;

  // Ignore no-op commits
  if (current && JSON.stringify(current) === JSON.stringify(snapshot)) {
    updateHistoryButtons();
    return false;
  }

  trimmed.push({ board: snapshot, bytes: JSON.stringify(snapshot).length * 2 });
  const bounded = enforceHistoryBudget(trimmed);

  setHistoryStack(bounded);
  setHistoryIndex(bounded.length - 1);
  updateHistoryButtons();
  scheduleSave();
  return true;
}

export function undo() {
  if (getHistoryIndex() > 0) {
    setHistoryIndex(getHistoryIndex() - 1);
    restoreFromHistory();
  }
}

export function redo() {
  if (getHistoryIndex() < getHistoryStack().length - 1) {
    setHistoryIndex(getHistoryIndex() + 1);
    restoreFromHistory();
  }
}

function restoreFromHistory() {
  const state = getHistoryStack()[getHistoryIndex()];
  setBoard(structuredClone(state.board));
  setSelectedObjectIds([]);
  redrawCanvas();
  updateHistoryButtons();
}

export function updateHistoryButtons() {
  const idx = getHistoryIndex();
  const len = getHistoryStack().length;

  // These DOM refs would need to be accessed from scene state or passed in
  // For now, we'll use the legacy approach but this should be refactored
  const refs = {
    undoBtn: document.getElementById('undoBtn'),
    redoBtn: document.getElementById('redoBtn'),
    undoBtnMobile: document.getElementById('undoBtnMobile'),
    redoBtnMobile: document.getElementById('redoBtnMobile'),
  };

  if (refs.undoBtn) refs.undoBtn.disabled = idx <= 0;
  if (refs.redoBtn) refs.redoBtn.disabled = idx >= len - 1;
  if (refs.undoBtnMobile) refs.undoBtnMobile.disabled = idx <= 0;
  if (refs.redoBtnMobile) refs.redoBtnMobile.disabled = idx >= len - 1;
}
