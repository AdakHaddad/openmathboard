// OpenMathBoard v3 — Select Tool (scene-based)
// Owns selection rect, click-to-select, drag-move, and anchor editing.

import {
  getBoard, getSelectedObjectIds, setSelectedObjectIds,
  getIsSelecting, setIsSelecting,
  getSelectionRect, setSelectionRect,
  getIsDraggingSelection, setIsDraggingSelection,
  getDragStartPos, setDragStartPos,
  getIsDraggingAnchor, setIsDraggingAnchor,
  getDraggingAnchorInfo, setDraggingAnchorInfo,
  getObjectById, updateObject,
  findAnchorAtPoint,
} from '../core/scene.js';
import { redrawCanvas } from '../canvas/renderer.js';
import { findObjectAtPoint, findObjectsInRect, moveSelectedObjects, updateSelectionCursor } from './selection.js';
import { saveToHistory } from '../core/history.js';
import { updatePropertyPanel } from '../ui/property-panel.js';
import { onAnchorDrag, getObjectBounds } from '../core/schema.js';

// ============ Render loop ============
let renderLoopActive = false;

function startRenderLoop() {
  if (renderLoopActive) return;
  renderLoopActive = true;
  renderLoopTick();
}

function stopRenderLoop() {
  renderLoopActive = false;
}

function renderLoopTick() {
  if (!renderLoopActive) return;
  requestAnimationFrame(() => {
    redrawCanvas();
    if (renderLoopActive) renderLoopTick();
  });
}

// ============ Select tool handlers ============

export function onSelectPointerDown(pos) {
  // Clear any selected images (legacy DOM state)
  document.querySelectorAll('.imported-image.selected').forEach(image => image.classList.remove('selected'));

  const selectedIds = getSelectedObjectIds();
  const board = getBoard();
  const camera = board.camera;

  // 1. Anchor hit (highest priority)
  if (selectedIds.length > 0) {
    for (const id of selectedIds) {
      const anchorHit = findAnchorAtPoint(pos.x, pos.y);
      if (anchorHit && anchorHit.objectId === id) {
        setIsDraggingAnchor(true);
        setDraggingAnchorInfo({ objectId: id, anchorId: anchorHit.anchor.id });
        setDragStartPos(pos);
        startRenderLoop();
        return;
      }
    }
  }

  // 2. Selection bounds hit → drag
  if (selectedIds.length > 0) {
    const PADDING = 6;
    const insideBounds = selectedIds.some(id => {
      const obj = getObjectById(id);
      if (!obj) return false;
      const bounds = getObjectBounds(obj);
      if (!bounds) return false;
      let testX = pos.x, testY = pos.y;
      const rotation = obj.rotation || 0;
      if (rotation !== 0) {
        const cx = bounds.x + bounds.width / 2;
        const cy = bounds.y + bounds.height / 2;
        const cos = Math.cos(-rotation);
        const sin = Math.sin(-rotation);
        const dx = pos.x - cx, dy = pos.y - cy;
        testX = cx + dx * cos - dy * sin;
        testY = cy + dx * sin + dy * cos;
      }
      return testX >= bounds.x - PADDING / camera.zoom &&
             testX <= bounds.x + bounds.width + PADDING / camera.zoom &&
             testY >= bounds.y - PADDING / camera.zoom &&
             testY <= bounds.y + bounds.height + PADDING / camera.zoom;
    });
    if (insideBounds) {
      setIsDraggingSelection(true);
      setDragStartPos(pos);
      startRenderLoop();
      return;
    }
  }

  // 3. Click on object → select
  const clickedObj = findObjectAtPoint(pos.x, pos.y);
  if (clickedObj) {
    setSelectedObjectIds([clickedObj.id]);
    setDragStartPos(pos);
    setIsDraggingSelection(true);
    updateSelectionCursor();
    updatePropertyPanel();
    redrawCanvas();
    startRenderLoop();
    return;
  }

  // 4. Start rectangle selection
  setSelectedObjectIds([]);
  setIsSelecting(true);
  setSelectionRect({ x1: pos.screenX, y1: pos.screenY, x2: pos.screenX, y2: pos.screenY });
  updateSelectionCursor();
  updatePropertyPanel();
  startRenderLoop();
}

export function onSelectPointerMove(pos) {
  // Anchor drag
  if (getIsDraggingAnchor()) {
    const info = getDraggingAnchorInfo();
    if (info) {
      const obj = getObjectById(info.objectId);
      if (obj) {
        onAnchorDrag(obj, info.anchorId, pos.x, pos.y);
      }
    }
    return;
  }

  // Selection drag
  if (getIsDraggingSelection() && getDragStartPos()) {
    const start = getDragStartPos();
    const dx = pos.x - start.x;
    const dy = pos.y - start.y;
    moveSelectedObjects(dx, dy);
    setDragStartPos(pos);
    return;
  }

  // Selection rect
  if (getIsSelecting() && getSelectionRect()) {
    const rect = getSelectionRect();
    setSelectionRect({ ...rect, x2: pos.screenX, y2: pos.screenY });
    return;
  }
}

export function onSelectPointerUp(pos) {
  if (getIsDraggingAnchor()) {
    setIsDraggingAnchor(false);
    setDraggingAnchorInfo(null);
    stopRenderLoop();
    saveToHistory();
    redrawCanvas();
    updatePropertyPanel();
    return;
  }

  if (getIsDraggingSelection()) {
    setIsDraggingSelection(false);
    setDragStartPos(null);
    stopRenderLoop();
    if (getSelectedObjectIds().length > 0) {
      saveToHistory();
      redrawCanvas();
    }
    updatePropertyPanel();
    return;
  }

  if (getIsSelecting() && getSelectionRect()) {
    const rect = getSelectionRect();
    const camera = getBoard().camera;
    const worldRect = {
      x1: rect.x1 / camera.zoom + camera.x,
      y1: rect.y1 / camera.zoom + camera.y,
      x2: rect.x2 / camera.zoom + camera.x,
      y2: rect.y2 / camera.zoom + camera.y
    };
    const found = findObjectsInRect(worldRect.x1, worldRect.y1, worldRect.x2 - worldRect.x1, worldRect.y2 - worldRect.y1);
    setSelectedObjectIds(found.map(o => o.id));
    setIsSelecting(false);
    setSelectionRect(null);
    updateSelectionCursor();
    updatePropertyPanel();
    stopRenderLoop();
    redrawCanvas();
    return;
  }
}

export function onSelectCancel() {
  if (getIsDraggingAnchor()) {
    setIsDraggingAnchor(false);
    setDraggingAnchorInfo(null);
  }
  if (getIsDraggingSelection()) {
    setIsDraggingSelection(false);
    setDragStartPos(null);
  }
  if (getIsSelecting()) {
    setIsSelecting(false);
    setSelectionRect(null);
  }
  stopRenderLoop();
  redrawCanvas();
}
