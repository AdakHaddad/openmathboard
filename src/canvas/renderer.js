// OpenMathBoard v3 — Unified Canvas Renderer (PR-104)
// Single renderer produces matching output for canvas/export/recording
import {
  getBoard, getSelectedObjectIds, getObjectById,
  getCamera, getCanvasRect, getCtx, getLiveCtx, setInvalidateCacheFn
} from '../core/scene.js';
import { perfSceneRedraw } from '../core/perf.js';
import { renderFreehand, getDashPattern } from '../shapes/freehand.js';
import { renderLine } from '../shapes/line.js';
import { renderCircle } from '../shapes/circle.js';
import { renderEllipse } from '../shapes/ellipse.js';
import { renderParabola } from '../shapes/parabola.js';
import { renderSine } from '../shapes/sine.js';
import { renderArrow } from '../shapes/arrow.js';
import { renderAxes } from '../shapes/axes.js';
import { renderAnchors } from './anchors.js';
import { renderImageObjects } from '../ui/images.js';
import { getObjectBounds as getObjectBoundsSchema, isPointNearObject as isPointNearObjectSchema } from '../core/schema.js';

// Shape renderer registry
const RENDERERS = {
  freehand: renderFreehand,
  line: renderLine,
  circle: renderCircle,
  ellipse: renderEllipse,
  parabola: renderParabola,
  sine: renderSine,
  cosine: renderSine,
  arrow: renderArrow,
  axes: renderAxes,
};

// Dirty flag for performance
let dirty = true;
export function markDirty() { dirty = true; }

// ============ Offscreen cache for committed objects ============
let offscreenCanvas = null;
let offscreenCtx = null;
let cacheValid = false;
let cachedCamera = { x: 0, y: 0, zoom: 1 };
let cachedObjectsLength = 0;

export function invalidateCache() { cacheValid = false; }

// Register with scene so addObject() auto-invalidates
setInvalidateCacheFn(invalidateCache);

function ensureOffscreen(width, height) {
  if (typeof OffscreenCanvas === 'undefined') return false;
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(width * dpr);
  const ph = Math.round(height * dpr);
  if (!offscreenCanvas || offscreenCanvas.width !== pw || offscreenCanvas.height !== ph) {
    offscreenCanvas = new OffscreenCanvas(pw, ph);
    offscreenCtx = offscreenCanvas.getContext('2d');
    cacheValid = false;
  }
  return true;
}

// ============ Main render — scene canvas ============

export function redrawScene() {
  perfSceneRedraw();
  const ctx = getCtx();
  const rect = getCanvasRect();
  if (!ctx || !rect) return;

  const camera = getCamera();
  const board = getBoard();
  const objects = board.objects;
  const useCache = ensureOffscreen(rect.width, rect.height);

  if (useCache) {
    const dpr = window.devicePixelRatio || 1;
    const cameraChanged = camera.x !== cachedCamera.x || camera.y !== cachedCamera.y || camera.zoom !== cachedCamera.zoom;
    if (!cacheValid || cameraChanged || objects.length !== cachedObjectsLength) {
      offscreenCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offscreenCtx.clearRect(0, 0, rect.width, rect.height);
      offscreenCtx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
      offscreenCtx.scale(camera.zoom, camera.zoom);
      for (const obj of objects) {
        drawObject(offscreenCtx, obj, camera);
      }
      // Render images
      renderImageObjects(offscreenCtx, camera);
      offscreenCtx.setTransform(1, 0, 0, 1, 0, 0);
      cachedCamera = { ...camera };
      cachedObjectsLength = objects.length;
      cacheValid = true;
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);
    ctx.drawImage(offscreenCanvas, 0, 0);
    ctx.restore();
  } else {
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.save();
    ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
    for (const obj of objects) {
      drawObject(ctx, obj, camera);
    }
    renderImageObjects(ctx, camera);
    ctx.restore();
  }
}

// ============ Live canvas — overlays ============

export function redrawLive() {
  const liveCtx = getLiveCtx();
  const rect = getCanvasRect();
  if (!liveCtx || !rect) return;

  const camera = getCamera();
  const dpr = window.devicePixelRatio || 1;

  // Clear entire live canvas
  liveCtx.save();
  liveCtx.setTransform(1, 0, 0, 1, 0, 0);
  liveCtx.clearRect(0, 0, rect.width * dpr, rect.height * dpr);
  liveCtx.restore();

  // Draw selection highlights + anchors for selected objects
  const selectedIds = getSelectedObjectIds();
  if (selectedIds.length > 0) {
    liveCtx.save();
    liveCtx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
    liveCtx.scale(camera.zoom, camera.zoom);
    
    for (const id of selectedIds) {
      const obj = getObjectById(id);
      if (obj) {
        // Draw selection outline
        drawSelectionOutline(liveCtx, obj, camera);
        // Draw anchors
        renderAnchors(liveCtx, obj, camera);
      }
    }
    liveCtx.restore();
  }

  // Draw selection rectangle while dragging (from legacy state)
  // This would need to be migrated to scene state
}

// ============ Backward-compatible wrapper ============

export function redrawCanvas() {
  redrawScene();
  redrawLive();
}

// ============ Object drawing ============

function getObjectRotation(obj) {
  return obj.rotation || 0;
}

function rotatePoint(x, y, cx, cy, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

export function drawObject(ctx, obj, camera) {
  if (!obj) return;

  ctx.strokeStyle = obj.color || '#000000';
  ctx.lineWidth = (obj.width || 4) / camera.zoom; // constant screen width
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const w = obj.width || 4;
  ctx.setLineDash(obj.dash ? getDashPattern(w) : []);

  const renderer = RENDERERS[obj.type];
  if (!renderer) return;

  // Apply rotation centrally to typed shapes and freehand strokes alike.
  const rotation = getObjectRotation(obj);
  const bounds = rotation !== 0 ? getObjectBoundsSchema(obj) : null;
  if (bounds) {
    const cx = (bounds.x + bounds.width / 2);
    const cy = (bounds.y + bounds.height / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.translate(-cx, -cy);
    renderer(ctx, obj);
    ctx.restore();
  } else {
    renderer(ctx, obj);
  }

  // Draw fill for closed shapes
  if (obj.fill && obj.fill !== 'none' && obj.fill !== 'transparent') {
    if (obj.fill === 'solid') {
      ctx.fillStyle = obj.color;
      // Re-run renderer with fill
      if (bounds) {
        const cx = (bounds.x + bounds.width / 2);
        const cy = (bounds.y + bounds.height / 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotation);
        ctx.translate(-cx, -cy);
        // Render fill path
        renderFillPath(ctx, obj);
        ctx.fill();
        ctx.restore();
      } else {
        renderFillPath(ctx, obj);
        ctx.fill();
      }
    }
  }

  ctx.setLineDash([]);
}

function renderFillPath(ctx, obj) {
  switch (obj.type) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(obj.cx, obj.cy, obj.r, 0, Math.PI * 2);
      break;
    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(obj.cx, obj.cy, obj.rx, obj.ry, obj.rotation, 0, Math.PI * 2);
      break;
    case 'freehand':
      if (obj.points.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(obj.points[0].x, obj.points[0].y);
        for (let i = 1; i < obj.points.length; i++) {
          ctx.lineTo(obj.points[i].x, obj.points[i].y);
        }
        ctx.closePath();
      }
      break;
    // Other closed shapes would need fill paths
  }
}

// ============ Selection rendering ============

function drawSelectionOutline(ctx, obj, camera) {
  const bounds = getObjectBoundsSchema(obj);
  if (!bounds) return;

  const padding = 6 / camera.zoom;
  const rotation = getObjectRotation(obj);
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  ctx.save();
  if (rotation !== 0) {
    ctx.translate(centerX, centerY);
    ctx.rotate(rotation);
    ctx.translate(-centerX, -centerY);
  }
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2 / camera.zoom;
  ctx.setLineDash([4 / camera.zoom, 4 / camera.zoom]);
  ctx.strokeRect(bounds.x - padding, bounds.y - padding, bounds.width + padding * 2, bounds.height + padding * 2);
  ctx.restore();
}

// ============ Legacy stroke bounds (backward compatibility) ============

/**
 * Compute bounding box of a legacy stroke object.
 * Returns { minX, minY, maxX, maxY } or null if not computable.
 * Used by property-panel.js for legacy stroke selection.
 */
export function getStrokeBounds(stroke) {
  if (!stroke || !stroke.shape) {
    // Freehand stroke
    if (!stroke.points || stroke.points.length === 0) return null;
    let minX = stroke.points[0].x, maxX = stroke.points[0].x;
    let minY = stroke.points[0].y, maxY = stroke.points[0].y;
    for (const p of stroke.points) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    return { minX, minY, maxX, maxY };
  }

  const shape = stroke.shape;
  switch (shape.type) {
    case 'circle':
      return { minX: shape.cx - shape.r, minY: shape.cy - shape.r, maxX: shape.cx + shape.r, maxY: shape.cy + shape.r };
    case 'ellipse': {
      const cos = Math.cos(shape.rotation || 0);
      const sin = Math.sin(shape.rotation || 0);
      const w = shape.rx * Math.abs(cos) + shape.ry * Math.abs(sin);
      const h = shape.rx * Math.abs(sin) + shape.ry * Math.abs(cos);
      return { minX: shape.cx - w, minY: shape.cy - h, maxX: shape.cx + w, maxY: shape.cy + h };
    }
    case 'line':
      return { minX: Math.min(shape.x1, shape.x2), minY: Math.min(shape.y1, shape.y2), maxX: Math.max(shape.x1, shape.x2), maxY: Math.max(shape.y1, shape.y2) };
    case 'parabola': {
      const ys = [shape.k, shape.a * (shape.xMin - shape.h) ** 2 + shape.k, shape.a * (shape.xMax - shape.h) ** 2 + shape.k];
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      return { minX: Math.min(shape.xMin, shape.xMax), minY, maxX: Math.max(shape.xMin, shape.xMax), maxY };
    }
    case 'sine':
    case 'cosine': {
      const amp = Math.abs(shape.A);
      return { minX: Math.min(shape.xMin, shape.xMax), minY: shape.D - amp, maxX: Math.max(shape.xMin, shape.xMax), maxY: shape.D + amp };
    }
    case 'arrow':
      return { minX: Math.min(shape.x1, shape.x2), minY: Math.min(shape.y1, shape.y2), maxX: Math.max(shape.x1, shape.x2), maxY: Math.max(shape.y1, shape.y2) };
    case 'axes':
      return { minX: shape.ox - shape.xLen, minY: shape.oy - shape.yLen, maxX: shape.ox + shape.xLen, maxY: shape.oy + shape.yLen };
    case 'image':
      return { minX: shape.x, minY: shape.y, maxX: shape.x + shape.width, maxY: shape.y + shape.height };
    default:
      return null;
  }
}

// ============ Backward-compatible exports ============

/**
 * Draw a legacy stroke object (used by recording, pen tool live preview).
 * This is an alias for renderFreehand with legacy stroke format.
 */
export function drawStroke(ctx, stroke, camera) {
  if (!stroke || !stroke.points || stroke.points.length < 2) return;

  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = (stroke.width || 4) / camera.zoom;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (stroke.dash) {
    ctx.setLineDash(getDashPattern(stroke.width || 4));
  } else {
    ctx.setLineDash([]);
  }

  const points = stroke.points;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  // Smooth curve through points
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
  }

  // Last point
  if (points.length > 1) {
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.setLineDash([]);
}

// Re-export getDashPattern from freehand for backward compatibility
export { getDashPattern };

// Re-export getObjectBounds from schema for backward compatibility
export { getObjectBoundsSchema as getObjectBounds };

// Re-export isPointNearObject from schema for backward compatibility
export { isPointNearObjectSchema as isPointNearObject };

