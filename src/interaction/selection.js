// OpenMathBoard v3 — Selection logic (scene-based)
import {
  getBoard, getSelectedObjectIds, setSelectedObjectIds,
  getIsSelecting, setIsSelecting,
  getSelectionRect, setSelectionRect,
  getIsDraggingSelection, setIsDraggingSelection,
  getDragStartPos, setDragStartPos,
  getClipboardObjects, setClipboardObjects,
  getCurrentTool,
  addObject,
} from '../core/scene.js';
import { redrawCanvas, invalidateCache, isPointNearObject, getObjectBounds } from '../canvas/renderer.js';
import { saveToHistory } from '../core/history.js';
import { t } from '../i18n/i18n.js';
import { showToast } from '../ui/toast.js';
import { updatePropertyPanel, hidePropertyPanel } from '../ui/property-panel.js';

export function clearSelection() {
  setSelectedObjectIds([]);
  setSelectionRect(null);
  setIsSelecting(false);
  setIsDraggingSelection(false);
  setDragStartPos(null);
  updateSelectionCursor();
  hidePropertyPanel();
  redrawCanvas();
}

export function updateSelectionCursor() {
  const refs = {
    canvasContainer: document.getElementById('canvasContainer'),
  };
  if (getCurrentTool() === 'select') {
    if (refs.canvasContainer) {
      refs.canvasContainer.classList.toggle('has-selection', getSelectedObjectIds().length > 0);
    }
  } else {
    if (refs.canvasContainer) {
      refs.canvasContainer.classList.remove('has-selection');
    }
  }
}

export function findObjectAtPoint(pos) {
  const board = getBoard();
  for (let i = board.objects.length - 1; i >= 0; i--) {
    const obj = board.objects[i];
    if (isPointNearObject(pos.x, pos.y, obj)) {
      return obj;
    }
  }
  return null;
}

export function findObjectsInRect(x, y, width, height) {
  const board = getBoard();
  const results = [];
  for (const obj of board.objects) {
    const bounds = getObjectBounds(obj);
    if (!bounds) continue;

    if (bounds.x + bounds.width >= x && bounds.x <= x + width &&
        bounds.y + bounds.height >= y && bounds.y <= y + height) {
      results.push(obj);
    }
  }
  return results;
}

export function moveSelectedObjects(dx, dy) {
  const board = getBoard();
  const selectedIds = getSelectedObjectIds();

  for (const id of selectedIds) {
    const obj = board.objects.find(o => o.id === id);
    if (!obj) continue;

    switch (obj.type) {
      case 'freehand':
        if (obj.points) {
          for (const pt of obj.points) {
            pt.x += dx;
            pt.y += dy;
          }
        }
        break;
      case 'circle':
        obj.cx += dx; obj.cy += dy;
        break;
      case 'ellipse':
        obj.cx += dx; obj.cy += dy;
        break;
      case 'line':
      case 'arrow':
        obj.x1 += dx; obj.y1 += dy;
        obj.x2 += dx; obj.y2 += dy;
        break;
      case 'parabola':
        obj.h += dx; obj.k += dy;
        obj.xMin += dx; obj.xMax += dx;
        break;
      case 'sine':
      case 'cosine':
        obj.C += dx; obj.D += dy;
        obj.xMin += dx; obj.xMax += dx;
        break;
      case 'axes':
        obj.ox += dx; obj.oy += dy;
        break;
      case 'image':
        obj.x += dx; obj.y += dy;
        break;
      case 'text':
      case 'latex':
        obj.x += dx; obj.y += dy;
        break;
    }
  }
  invalidateCache();
}

export function deleteSelectedObjects() {
  const selectedIds = getSelectedObjectIds();
  if (selectedIds.length === 0) return;

  const board = getBoard();
  board.objects = board.objects.filter(o => !selectedIds.includes(o.id));
  setSelectedObjectIds([]);
  invalidateCache();
  redrawCanvas();
  saveToHistory();
}

export function copySelectedObjects() {
  const selectedIds = getSelectedObjectIds();
  if (selectedIds.length === 0) return;

  const board = getBoard();
  const copied = selectedIds.map(id => {
    const obj = board.objects.find(o => o.id === id);
    return obj ? JSON.parse(JSON.stringify(obj)) : null;
  }).filter(Boolean);

  setClipboardObjects(copied);
  showToast(copied.length === 1 ? t('toastCopiedStroke') : t('toastCopiedStrokes', copied.length), 'success');
}

export function pasteObjects() {
  const clipboard = getClipboardObjects();
  if (clipboard.length === 0) return;

  const offset = 20;
  const board = getBoard();

  const newObjects = clipboard.map(obj => {
    const copy = JSON.parse(JSON.stringify(obj));
    copy.id = crypto.randomUUID();
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();

    switch (copy.type) {
      case 'freehand':
        if (copy.points) {
          for (const pt of copy.points) {
            pt.x += offset;
            pt.y += offset;
          }
        }
        break;
      case 'circle':
        copy.cx += offset; copy.cy += offset;
        break;
      case 'ellipse':
        copy.cx += offset; copy.cy += offset;
        break;
      case 'line':
      case 'arrow':
        copy.x1 += offset; copy.y1 += offset;
        copy.x2 += offset; copy.y2 += offset;
        break;
      case 'parabola':
        copy.h += offset; copy.k += offset;
        copy.xMin += offset; copy.xMax += offset;
        break;
      case 'sine':
      case 'cosine':
        copy.C += offset; copy.D += offset;
        copy.xMin += offset; copy.xMax += offset;
        break;
      case 'axes':
        copy.ox += offset; copy.oy += offset;
        break;
      case 'image':
        copy.x += offset; copy.y += offset;
        break;
      case 'text':
      case 'latex':
        copy.x += offset; copy.y += offset;
        break;
    }

    return copy;
  });

  const startLength = board.objects.length;
  board.objects.push(...newObjects);
  const newIds = newObjects.map((_, i) => board.objects[startLength + i].id);

  setSelectedObjectIds(newIds);
  updateSelectionCursor();
  invalidateCache();
  redrawCanvas();
  saveToHistory();
  showToast(t('toastPasted'), 'success');
}

// ============ Legacy exports for backward compatibility ============
// These delegate to the new scene-based functions but use legacy stroke indices

export function deleteSelectedStrokes() {
  return deleteSelectedObjects();
}

export function copySelectedStrokes() {
  return copySelectedObjects();
}

export function pasteStrokes() {
  return pasteObjects();
}

// Legacy function names for stroke-based selection
export function findStrokeAtPoint(pos) {
  const obj = findObjectAtPoint(pos);
  if (obj) {
    // Convert to legacy format - find index
    const board = getBoard();
    return board.objects.findIndex(o => o.id === obj.id);
  }
  return -1;
}

export function findStrokesInRect(rect) {
  const minX = Math.min(rect.x1, rect.x2);
  const maxX = Math.max(rect.x1, rect.x2);
  const minY = Math.min(rect.y1, rect.y2);
  const maxY = Math.max(rect.y1, rect.y2);

  const objects = findObjectsInRect(minX, minY, maxX - minX, maxY - minY);
  const board = getBoard();
  return objects.map(obj => board.objects.findIndex(o => o.id === obj.id));
}

export function moveSelectedStrokes(dx, dy) {
  return moveSelectedObjects(dx, dy);
}
