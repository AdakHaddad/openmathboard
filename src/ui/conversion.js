// OpenMathBoard v3 — "Draw then choose" conversion popup (scene-based)
import { getBoard, removeObject, addObject, getCamera } from '../core/scene.js';
import {
  detectLine, detectCircle,
  getSmartShapeParams, simplifyStrokePoints, getBounds, generateCirclePoints
} from '../interaction/detection.js';
import { redrawCanvas, invalidateCache } from '../canvas/renderer.js';
import { saveToHistory } from '../core/history.js';
import { t } from '../i18n/i18n.js';
import { factories } from '../core/schema.js';

let popupEl = null;
let popupTimer = null;
let pendingStroke = null;

export function initConversionPopup() {
  popupEl = document.getElementById('conversionPopup');
}

/**
 * After a freehand stroke ends, detect candidate shapes and show popup
 * @param {Object} stroke - The freehand scene object that was just drawn
 * @param {number} screenX - Screen X coordinate for popup positioning
 * @param {number} screenY - Screen Y coordinate for popup positioning
 */
export function showConversionPopup(stroke, screenX, screenY) {
  if (!popupEl || !stroke || !stroke.points || stroke.points.length < 10) return;

  const rawPoints = simplifyStrokePoints(stroke.points, Math.max(1.5, stroke.width * 0.5));
  if (rawPoints.length < 10) return;

  const bounds = getBounds(rawPoints);
  const diag = Math.max(1, Math.hypot(bounds.w, bounds.h));
  if (diag < 12) return;

  // Use fixed moderate sensitivity (50)
  const params = getSmartShapeParams(50);

  const candidates = [];

  const lineResult = detectLine(rawPoints, diag, stroke.width, params);
  if (lineResult && lineResult.score >= params.acceptLine) {
    candidates.push({ type: 'line', score: lineResult.score, data: lineResult });
  }

  const circleResult = detectCircle(rawPoints, diag, stroke.width, params);
  if (circleResult && circleResult.score >= params.acceptCircle) {
    candidates.push({ type: 'circle', score: circleResult.score, data: circleResult });
  }

  // Also check for parabola
  const parabolaResult = detectParabola(rawPoints, diag, stroke.width, params);
  if (parabolaResult && parabolaResult.score >= (params.acceptParabola || 0.45)) {
    candidates.push({ type: 'parabola', score: parabolaResult.score, data: parabolaResult });
  }

  if (candidates.length === 0) return;

  candidates.sort((a, b) => b.score - a.score);

  // Store the stroke for conversion
  pendingStroke = stroke;

  // Build popup content
  const shapeLabels = {
    line: t('shapeLine'),
    circle: t('shapeCircle'),
    parabola: t('shapeParabola'),
  };

  const shapeIcons = {
    line: '📏',
    circle: '⭕',
    parabola: '📈',
  };

  popupEl.innerHTML = candidates.map(c =>
    `<button data-shape="${c.type}">${shapeIcons[c.type] || ''} ${shapeLabels[c.type] || c.type}</button>`
  ).join('') + `<button data-shape="keep">${t('shapeKeep')}</button>`;

  // Position near stroke end
  popupEl.style.left = Math.min(screenX + 10, window.innerWidth - 200) + 'px';
  popupEl.style.top = Math.max(screenY - 40, 60) + 'px';
  popupEl.classList.add('show');

  // Auto-dismiss after 3s
  clearTimeout(popupTimer);
  popupTimer = setTimeout(() => {
    popupEl.classList.remove('show');
    pendingStroke = null;
  }, 3000);

  // Handle clicks
  popupEl.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const shapeType = btn.dataset.shape;
    if (shapeType && shapeType !== 'keep') {
      convertStroke(shapeType, candidates);
    }

    popupEl.classList.remove('show');
    clearTimeout(popupTimer);
    pendingStroke = null;
  };
}

function convertStroke(shapeType, candidates) {
  if (!pendingStroke) return;

  const board = getBoard();
  const candidate = candidates.find(c => c.type === shapeType);
  if (!candidate) return;

  // Remove the freehand stroke
  removeObject(pendingStroke.id);

  // Create the new shape object
  let newObj;
  if (shapeType === 'line') {
    const r = candidate.data;
    newObj = factories.line(r.p1.x, r.p1.y, r.p2.x, r.p2.y);
  } else if (shapeType === 'circle') {
    const r = candidate.data;
    newObj = factories.circle(r.cx, r.cy, r.r);
  } else if (shapeType === 'parabola') {
    const r = candidate.data;
    // Convert parabola fit to vertex form
    const h = -r.b / (2 * r.a) + r.origin;
    const k = r.c - r.b * r.b / (4 * r.a);
    const xMin = r.tMin;
    const xMax = r.tMax;
    newObj = factories.parabola(h, k, r.a, xMin, xMax);
  }

  if (newObj) {
    // Copy style from original stroke
    newObj.color = pendingStroke.color;
    newObj.width = pendingStroke.width;
    newObj.dash = pendingStroke.dash;

    addObject(newObj);
    invalidateCache();
    redrawCanvas();
    saveToHistory();
  }
}

export function hideConversionPopup() {
  if (popupEl) popupEl.classList.remove('show');
  clearTimeout(popupTimer);
  pendingStroke = null;
}
