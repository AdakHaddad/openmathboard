// OpenMathBoard v3 — Centralized state management (backward compatibility layer)
// Re-exports from scene.js for modules not yet migrated

import * as scene from './scene.js';

// Re-export everything from scene for backward compatibility
export const TOOLS = scene.TOOLS;

// Legacy constants (kept for compatibility)
export const DEFAULT_COLOR = '#000000';
export const DEFAULT_STROKE_WIDTH = 4;

// Smart shapes (legacy - will be removed after conversion popup migration)
export const SMART_SHAPE_MIN_POINTS = 10;
export const SMART_SHAPE_DEFAULTS = {
  enabled: true,
  sensitivity: 50
};
export const SMART_SHAPE_STORAGE_KEY = 'openmathboard.smartShapes.v1';
export const SMART_SHAPE_DEBUG_THROTTLE_MS = 250;

// ============ State (delegates to scene) ============

// Tool state
let currentTool = scene.TOOLS.PEN;
let currentColor = DEFAULT_COLOR;
let currentStrokeWidth = DEFAULT_STROKE_WIDTH;
let currentDash = false;
let isDrawing = false;
let currentStroke = null;

// Selection state (legacy - uses stroke indices)
let selectedStrokes = [];
let selectionRect = null;
let isSelecting = false;
let isDraggingSelection = false;
let dragStartPos = null;
let clipboardStrokes = [];

// Anchor drag state
let isDraggingAnchor = false;
let draggingAnchorInfo = null;

// Smart shape state
let smartShapeSettings = { ...SMART_SHAPE_DEFAULTS };
let smartShapeDebugEnabled = false;
let lastSmartShapeDebugAt = 0;
let lastSmartShapeDebugKey = '';

// DOM refs
let domRefs = {};

// ============ Getters (backward compatibility) ============
export function getCurrentTool() { return currentTool; }
export function getCurrentColor() { return currentColor; }
export function getCurrentStrokeWidth() { return currentStrokeWidth; }
export function getCurrentDash() { return currentDash; }
export function getIsDrawing() { return isDrawing; }
export function getCurrentStroke() { return currentStroke; }

// Legacy strokes getter - delegates to scene board objects
export function getStrokes() {
  const board = scene.getBoard();
  // Convert scene objects to legacy stroke format for backward compatibility
  return board.objects.map(obj => convertSceneObjectToLegacyStroke(obj));
}

export function getHistoryStack() { return scene.getHistoryStack(); }
export function getHistoryIndex() { return scene.getHistoryIndex(); }

// Canvas getters delegate to scene
export function getCanvas() { return scene.getCanvas(); }
export function getCtx() { return scene.getCtx(); }
export function getLiveCanvas() { return scene.getLiveCanvas(); }
export function getLiveCtx() { return scene.getLiveCtx(); }
export function getCanvasRect() { return scene.getCanvasRect(); }

export function getSelectedStrokes() { return selectedStrokes; }
export function getSelectionRect() { return selectionRect; }
export function getIsSelecting() { return isSelecting; }
export function getIsDraggingSelection() { return isDraggingSelection; }
export function getDragStartPos() { return dragStartPos; }
export function getClipboardStrokes() { return clipboardStrokes; }
export function getIsDraggingAnchor() { return isDraggingAnchor; }
export function getDraggingAnchorInfo() { return draggingAnchorInfo; }
export function getSmartShapeSettings() { return smartShapeSettings; }
export function getSmartShapeDebugEnabled() { return smartShapeDebugEnabled; }
export function getLastSmartShapeDebugAt() { return lastSmartShapeDebugAt; }
export function getLastSmartShapeDebugKey() { return lastSmartShapeDebugKey; }

// Camera getter delegates to scene
export function getCamera() { return scene.getBoard().camera; }
export function getDomRefs() { return scene.getDomRefs(); }

// ============ Setters (backward compatibility) ============
export function setCurrentTool(v) { currentTool = v; }
export function setCurrentColor(v) { currentColor = v; }
export function setCurrentStrokeWidth(v) { currentStrokeWidth = v; }
export function setCurrentDash(v) { currentDash = v; }
export function setIsDrawing(v) { isDrawing = v; }
export function setCurrentStroke(v) { currentStroke = v; }
export function setStrokes(v) { 
  // Legacy - convert strokes to scene objects
  const board = scene.getBoard();
  board.objects = v.map(convertLegacyStrokeToSceneObject);
}
export function setHistoryStack(v) { scene.setHistoryStack(v); }
export function setHistoryIndex(v) { scene.setHistoryIndex(v); }

// Canvas setters delegate to scene
export function setCanvas(v) { scene.setCanvas(v); }
export function setCtx(v) { scene.setCtx(v); }
export function setLiveCanvas(v) { scene.setLiveCanvas(v); }
export function setLiveCtx(v) { scene.setLiveCtx(v); }
export function setCanvasRect(v) { scene.setCanvasRect(v); }

export function setSelectedStrokes(v) { selectedStrokes = v; }
export function setSelectionRect(v) { selectionRect = v; }
export function setIsSelecting(v) { isSelecting = v; }
export function setIsDraggingSelection(v) { isDraggingSelection = v; }
export function setDragStartPos(v) { dragStartPos = v; }
export function setClipboardStrokes(v) { clipboardStrokes = v; }
export function setIsDraggingAnchor(v) { isDraggingAnchor = v; }
export function setDraggingAnchorInfo(v) { draggingAnchorInfo = v; }
export function setSmartShapeSettings(v) { smartShapeSettings = v; }
export function setSmartShapeDebugEnabled(v) { smartShapeDebugEnabled = v; }
export function setLastSmartShapeDebugAt(v) { lastSmartShapeDebugAt = v; }
export function setLastSmartShapeDebugKey(v) { lastSmartShapeDebugKey = v; }
export function setCamera(v) { scene.updateCamera(v); }
export function setDomRefs(v) { scene.setDomRefs(v); }

// ============ Helpers ============
export function updateCamera(partial) {
  scene.updateCamera(partial);
}

// Convert scene object to legacy stroke format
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
    // Images are handled separately in DOM
    stroke.shape = { type: 'image', x: obj.x, y: obj.y, width: obj.width, height: obj.height };
    stroke.points = [];
  }
  return stroke;
}

// Convert legacy stroke to scene object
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

  // Default to freehand
  return { ...base, type: 'freehand', points: stroke.points || [] };
}
