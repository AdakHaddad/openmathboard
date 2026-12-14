// OpenMathBoard v3 — Unified Scene State (PR-101, PR-102)
import {
  SCHEMA_VERSION,
  createBoard,
  validateBoard,
  migrateBoard,
  factories,
  getObjectBounds,
  isPointNearObject,
  getAnchors,
  onAnchorDrag,
  DEFAULT_STYLE,
  SceneObjectType,
} from './schema.js';

// ============ Constants ============
export const TOOLS = {
  PEN: 'pen',
  ERASER: 'eraser',
  SELECT: 'select',
};

// ============ State ============
let board = createBoard();
let historyStack = [];
let historyIndex = -1;
let selectedObjectIds = [];  // Array of object IDs
let isDraggingAnchor = false;
let draggingAnchorInfo = null; // { objectId, anchorId }

// DOM refs (for backwards compatibility during migration)
let domRefs = {};

// Canvas state (legacy - still needed for renderer)
let canvas = null;
let ctx = null;
let liveCanvas = null;
let liveCtx = null;
let canvasRect = null;

// Legacy tool state (for backward compatibility)
let currentTool = TOOLS.PEN;
let currentColor = DEFAULT_STYLE.color;
let currentStrokeWidth = DEFAULT_STYLE.width;
let currentDash = DEFAULT_STYLE.dash;
let isDrawing = false;
let currentStroke = null;

// Legacy selection state (uses stroke indices)
let selectedStrokes = [];
let selectionRect = null;
let isSelecting = false;
let isDraggingSelection = false;
let dragStartPos = null;
let clipboardStrokes = [];

// Smart shape state (legacy)
let smartShapeSettings = { enabled: true, sensitivity: 50 };
let smartShapeDebugEnabled = false;
let lastSmartShapeDebugAt = 0;
let lastSmartShapeDebugKey = '';

// ============ Cache invalidation callback ============
let _invalidateCache = null;
export function setInvalidateCacheFn(fn) { _invalidateCache = fn; }
function notifyCacheInvalid() { if (_invalidateCache) _invalidateCache(); }

// ============ Getters ============
export function getBoard() { return board; }
export function getObjects() { return board.objects; }
export function getCamera() { return board.camera; }
export function getHistoryStack() { return historyStack; }
export function getHistoryIndex() { return historyIndex; }
export function getSelectedObjectIds() { return selectedObjectIds; }
export function getIsDraggingAnchor() { return isDraggingAnchor; }
export function getDraggingAnchorInfo() { return draggingAnchorInfo; }
export function getDomRefs() { return domRefs; }

// Legacy getters (backward compatibility)
export function getCurrentTool() { return currentTool; }
export function getCurrentColor() { return currentColor; }
export function getCurrentStrokeWidth() { return currentStrokeWidth; }
export function getCurrentDash() { return currentDash; }
export function getIsDrawing() { return isDrawing; }
export function getCurrentStroke() { return currentStroke; }
export function getStrokes() {
  const board = getBoard();
  return board.objects.map(obj => convertSceneObjectToLegacyStroke(obj));
}
export function getCanvas() { return canvas; }
export function getCtx() { return ctx; }
export function getLiveCanvas() { return liveCanvas; }
export function getLiveCtx() { return liveCtx; }
export function getCanvasRect() { return canvasRect; }
export function getSelectedStrokes() { return selectedStrokes; }
export function getSelectionRect() { return selectionRect; }
export function getIsSelecting() { return isSelecting; }
export function getIsDraggingSelection() { return isDraggingSelection; }
export function getDragStartPos() { return dragStartPos; }
export function getClipboardStrokes() { return clipboardStrokes; }
export function getSmartShapeSettings() { return smartShapeSettings; }
export function getSmartShapeDebugEnabled() { return smartShapeDebugEnabled; }
export function getLastSmartShapeDebugAt() { return lastSmartShapeDebugAt; }
export function getLastSmartShapeDebugKey() { return lastSmartShapeDebugKey; }

// ============ Setters ============
export function setBoard(b) { board = b; }
export function setHistoryStack(v) { historyStack = v; }
export function setHistoryIndex(v) { historyIndex = v; }
export function setSelectedObjectIds(v) { selectedObjectIds = v; }
export function setIsDraggingAnchor(v) { isDraggingAnchor = v; }
export function setDraggingAnchorInfo(v) { draggingAnchorInfo = v; }
export function setDomRefs(v) { domRefs = v; }

// Legacy setters
export function setCurrentTool(v) { currentTool = v; }
export function setCurrentColor(v) { currentColor = v; }
export function setCurrentStrokeWidth(v) { currentStrokeWidth = v; }
export function setCurrentDash(v) { currentDash = v; }
export function setIsDrawing(v) { isDrawing = v; }
export function setCurrentStroke(v) { currentStroke = v; }
export function setStrokes(v) {
  board.objects = v.map(convertLegacyStrokeToSceneObject);
  board.meta.updatedAt = Date.now();
}
export function setCanvas(v) { canvas = v; }
export function setCtx(v) { ctx = v; }
export function setLiveCanvas(v) { liveCanvas = v; }
export function setLiveCtx(v) { liveCtx = v; }
export function setCanvasRect(v) { canvasRect = v; }
export function setSelectedStrokes(v) { selectedStrokes = v; }
export function setSelectionRect(v) { selectionRect = v; }
export function setIsSelecting(v) { isSelecting = v; }
export function setIsDraggingSelection(v) { isDraggingSelection = v; }
export function setDragStartPos(v) { dragStartPos = v; }
export function setClipboardStrokes(v) { clipboardStrokes = v; }
export function setSmartShapeSettings(v) { smartShapeSettings = v; }
export function setSmartShapeDebugEnabled(v) { smartShapeDebugEnabled = v; }
export function setLastSmartShapeDebugAt(v) { lastSmartShapeDebugAt = v; }
export function setLastSmartShapeDebugKey(v) { lastSmartShapeDebugKey = v; }

// ============ Camera Helpers ============
export function updateCamera(partial) {
  board.camera = { ...board.camera, ...partial };
  board.meta.updatedAt = Date.now();
  notifyCacheInvalid();
}

// ============ Object Management ============
function _addObject(obj) {
  board.objects.push(obj);
  board.meta.updatedAt = Date.now();
  notifyCacheInvalid();
  return obj;
}

function _removeObject(objectId) {
  const idx = board.objects.findIndex(o => o.id === objectId);
  if (idx !== -1) {
    board.objects.splice(idx, 1);
    board.meta.updatedAt = Date.now();
    notifyCacheInvalid();
    return true;
  }
  return false;
}

function _removeObjects(objectIds) {
  const idSet = new Set(objectIds);
  board.objects = board.objects.filter(o => !idSet.has(o.id));
  board.meta.updatedAt = Date.now();
  notifyCacheInvalid();
}

function _getObjectById(objectId) {
  return board.objects.find(o => o.id === objectId) || null;
}

function _updateObject(objectId, updates) {
  const obj = _getObjectById(objectId);
  if (obj) {
    Object.assign(obj, updates);
    obj.updatedAt = Date.now();
    board.meta.updatedAt = Date.now();
    notifyCacheInvalid();
    return true;
  }
  return false;
}

// Export wrapped versions
export const addObject = _addObject;
export const removeObject = _removeObject;
export const removeObjects = _removeObjects;
export const getObjectById = _getObjectById;
export const updateObject = _updateObject;

// ============ Selection ============
export function selectObjects(objectIds, replace = true) {
  if (replace) {
    selectedObjectIds = objectIds.slice();
  } else {
    const existing = new Set(selectedObjectIds);
    for (const id of objectIds) existing.add(id);
    selectedObjectIds = Array.from(existing);
  }
}

export function clearSelection() {
  selectedObjectIds = [];
}

export function getSelectedObjects() {
  return selectedObjectIds.map(id => getObjectById(id)).filter(Boolean);
}

export function isSelected(objectId) {
  return selectedObjectIds.includes(objectId);
}

// ============ Hit Testing ============
export function findObjectAtPoint(wx, wy, threshold = 10) {
  for (let i = board.objects.length - 1; i >= 0; i--) {
    const obj = board.objects[i];
    if (isPointNearObject(wx, wy, obj, threshold)) {
      return obj;
    }
  }
  return null;
}

export function findObjectsInRect(x, y, width, height) {
  const results = [];
  for (const obj of board.objects) {
    const bounds = getObjectBounds(obj);
    if (!bounds) continue;
    if (!(bounds.x + bounds.width < x || bounds.x > x + width ||
          bounds.y + bounds.height < y || bounds.y > y + height)) {
      results.push(obj);
    }
  }
  return results;
}

// ============ Anchor Handling ============
export function findAnchorAtPoint(wx, wy, threshold = 22) {
  for (const id of selectedObjectIds) {
    const obj = getObjectById(id);
    if (!obj) continue;
    const anchors = getAnchors(obj);
    for (const anchor of anchors) {
      const dist = Math.hypot(wx - anchor.x, wy - anchor.y);
      if (dist <= threshold) {
        return { objectId: obj.id, anchor };
      }
    }
  }
  return null;
}

// ============ Clipboard ============
let clipboardObjects = [];

export function getClipboardObjects() { return clipboardObjects; }
export function setClipboardObjects(v) { clipboardObjects = v; }

// ============ Schema Helpers ============
export {
  SCHEMA_VERSION,
  createBoard,
  validateBoard,
  migrateBoard,
  factories,
  getObjectBounds,
  isPointNearObject,
  getAnchors,
  onAnchorDrag,
  DEFAULT_STYLE,
  SceneObjectType,
};

// ============ Legacy conversion helpers ============
function convertSceneObjectToLegacyStroke(obj) {
  const stroke = {
    id: obj.id,
    color: obj.color,
    width: obj.width,
    dash: obj.dash,
    fill: obj.fill,
    type: obj.type,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };

  if (obj.type === 'freehand') {
    stroke.points = obj.points;
  } else if (obj.type === 'circle') {
    stroke.shape = { type: 'circle', cx: obj.cx, cy: obj.cy, r: obj.r };
    stroke.points = [];
  } else if (obj.type === 'ellipse') {
    stroke.shape = { type: 'ellipse', cx: obj.cx, cy: obj.cy, rx: obj.rx, ry: obj.ry, rotation: obj.rotation };
    stroke.points = [];
  } else if (obj.type === 'line') {
    stroke.shape = { type: 'line', x1: obj.x1, y1: obj.y1, x2: obj.x2, y2: obj.y2 };
    stroke.points = [];
  } else if (obj.type === 'parabola') {
    stroke.shape = { type: 'parabola', h: obj.h, k: obj.k, a: obj.a, xMin: obj.xMin, xMax: obj.xMax };
    stroke.points = [];
  } else if (obj.type === 'sine' || obj.type === 'cosine') {
    stroke.shape = { type: obj.type, A: obj.A, B: obj.B, C: obj.C, D: obj.D, xMin: obj.xMin, xMax: obj.xMax };
    stroke.points = [];
  } else if (obj.type === 'arrow') {
    stroke.shape = { type: 'arrow', x1: obj.x1, y1: obj.y1, x2: obj.x2, y2: obj.y2 };
    stroke.points = [];
  } else if (obj.type === 'axes') {
    stroke.shape = { type: 'axes', ox: obj.ox, oy: obj.oy, xLen: obj.xLen, yLen: obj.yLen };
    stroke.points = [];
  } else if (obj.type === 'image') {
    stroke.shape = { type: 'image', x: obj.x, y: obj.y, width: obj.width, height: obj.height };
    stroke.points = [];
  }
  return stroke;
}

function convertLegacyStrokeToSceneObject(stroke) {
  if (!stroke.shape) {
    return {
      id: stroke.id || crypto.randomUUID(),
      type: 'freehand',
      color: stroke.color || '#000000',
      width: stroke.width || 4,
      dash: stroke.dash || false,
      fill: stroke.fill || 'none',
      points: stroke.points || [],
      createdAt: stroke.createdAt || Date.now(),
      updatedAt: stroke.updatedAt || Date.now(),
    };
  }

  const shape = stroke.shape;
  const base = {
    id: stroke.id || crypto.randomUUID(),
    color: stroke.color || '#000000',
    width: stroke.width || 4,
    dash: stroke.dash || false,
    fill: stroke.fill || 'none',
    createdAt: stroke.createdAt || Date.now(),
    updatedAt: stroke.updatedAt || Date.now(),
  };

  if (shape.type === 'circle') {
    return { ...base, type: 'circle', cx: shape.cx, cy: shape.cy, r: shape.r };
  }
  if (shape.type === 'ellipse') {
    return { ...base, type: 'ellipse', cx: shape.cx, cy: shape.cy, rx: shape.rx, ry: shape.ry, rotation: shape.rotation || 0 };
  }
  if (shape.type === 'line') {
    return { ...base, type: 'line', x1: shape.x1, y1: shape.y1, x2: shape.x2, y2: shape.y2 };
  }
  if (shape.type === 'parabola') {
    return { ...base, type: 'parabola', h: shape.h, k: shape.k, a: shape.a, xMin: shape.xMin, xMax: shape.xMax };
  }
  if (shape.type === 'sine' || shape.type === 'cosine') {
    return { ...base, type: shape.type, A: shape.A, B: shape.B, C: shape.C, D: shape.D, xMin: shape.xMin, xMax: shape.xMax };
  }
  if (shape.type === 'arrow') {
    return { ...base, type: 'arrow', x1: shape.x1, y1: shape.y1, x2: shape.x2, y2: shape.y2 };
  }
  if (shape.type === 'axes') {
    return { ...base, type: 'axes', ox: shape.ox, oy: shape.oy, xLen: shape.xLen, yLen: shape.yLen };
  }

  return { ...base, type: 'freehand', points: stroke.points || [] };
}
