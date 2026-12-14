// OpenMathBoard v3 — Shape palette UI (toolbar drawer) (scene-based)
import { getBoard, getCamera, getCanvasRect, getDomRefs, addObject } from '../core/scene.js';
import { screenToWorld } from '../canvas/camera.js';
import { redrawCanvas } from '../canvas/renderer.js';
import { saveToHistory } from '../core/history.js';
import { hideHeroSection } from './hero.js';
import { t } from '../i18n/i18n.js';
import { hidePropertyPanel, updatePropertyPanel } from './property-panel.js';
import { makeBottomSheetDismissible } from './bottom-sheet.js';
import { factories } from '../core/schema.js';

let paletteEl = null;
let isOpen = false;
let canvasCloseBound = false;

// Drag state
let dragShape = null;
let dragGhost = null;
let dragStartX = 0;
let dragStartY = 0;
let dragStarted = false;
const DRAG_THRESHOLD = 8; // min pixels before drag activates

const SHAPE_TYPES = [
  'hline', 'vline', 'square', 'rectangle', 'triangle',
  'circle', 'ellipse', 'parabola', 'hyperbola',
  'sine', 'cosine', 'arrow', 'axes',
];

const SHAPE_ICONS = {
  hline: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><line x1="2" y1="16" x2="30" y2="16"/></svg>',
  vline: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><line x1="16" y1="2" x2="16" y2="30"/></svg>',
  square: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="24" height="24"/></svg>',
  rectangle: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="28" height="18"/></svg>',
  triangle: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><polygon points="16,4 4,28 28,28"/></svg>',
  circle: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="16" r="12"/></svg>',
  ellipse: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="16" cy="16" rx="14" ry="9"/></svg>',
  parabola: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4 Q16 32 28 4"/></svg>',
  sine: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 16 C8 4 12 4 16 16 S24 28 30 16"/></svg>',
  cosine: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 8 C8 8 8 24 16 24 S24 8 30 8"/></svg>',
  arrow: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="16" x2="24" y2="16"/><polyline points="20 10 26 16 20 22"/></svg>',
  axes: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="20" x2="28" y2="20"/><line x1="10" y1="28" x2="10" y2="4"/><polyline points="6 8 10 4 14 8"/><polyline points="24 16 28 20 24 24"/></svg>',
  hyperbola: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4 Q12 16 4 28"/><path d="M28 4 Q20 16 28 28"/></svg>',
};

// Default placement parameters for each shape type
const SHAPE_DEFAULTS = {
  hline: () => factories.line(-200, 0, 200, 0),
  vline: () => factories.line(0, -200, 0, 200),
  square: (cx, cy) => factories.ellipse(cx, cy, 100, 100, 0), // Use ellipse for square
  rectangle: (cx, cy) => factories.ellipse(cx, cy, 150, 80, 0),
  triangle: (cx, cy) => {
    const size = 100;
    // Triangle as 3-point freehand
    return factories.freehand([
      { x: cx, y: cy - size },
      { x: cx - size, y: cy + size * 0.6 },
      { x: cx + size, y: cy + size * 0.6 },
      { x: cx, y: cy - size },
    ]);
  },
  circle: (cx, cy) => factories.circle(cx, cy, 80),
  ellipse: (cx, cy) => factories.ellipse(cx, cy, 120, 60, 0),
  parabola: (cx, cy) => factories.parabola(cx, cy, 0.005, cx - 150, cx + 150),
  sine: (cx, cy) => factories.sine(60, 0.05, cx, cy, cx - 300, cx + 300),
  cosine: (cx, cy) => factories.sine(60, 0.05, cx, cy, cx - 300, cx + 300, 'cosine'),
  arrow: (cx, cy) => factories.arrow(cx - 100, cy, cx + 100, cy),
  axes: (cx, cy) => factories.axes(cx, cy, 200, 200),
  hyperbola: (cx, cy) => factories.hyperbola ? factories.hyperbola(cx, cy, 80, 60, cx - 200, cx + 200) : null,
};

export function initShapePalette() {
  paletteEl = document.getElementById('shapePalette');
  if (!paletteEl) {
    paletteEl = document.createElement('div');
    paletteEl.id = 'shapePalette';
    paletteEl.className = 'shape-palette';
    document.body.appendChild(paletteEl);
  }

  buildPalette();
  makeBottomSheetDismissible(paletteEl, closeShapePaletteWithUI);

  if (!canvasCloseBound) {
    const liveCanvas = document.getElementById('liveCanvas');
    liveCanvas?.addEventListener('pointerdown', () => closeShapePaletteWithUI());
    canvasCloseBound = true;
  }
}

function buildPalette() {
  if (!paletteEl) return;

  paletteEl.innerHTML = '';

  const title = document.createElement('div');
  title.className = 'shape-palette-title';
  title.setAttribute('data-i18n', 'shapePalette');
  title.textContent = t('shapePalette');
  paletteEl.appendChild(title);

  const grid = document.createElement('div');
  grid.className = 'shape-palette-grid';

  for (const shape of SHAPE_TYPES) {
    const i18nKey = 'shape' + shape.charAt(0).toUpperCase() + shape.slice(1);
    const item = document.createElement('button');
    item.className = 'shape-palette-item';
    item.dataset.shape = shape;
    item.innerHTML = `${SHAPE_ICONS[shape] || ''}<span data-i18n="${i18nKey}">${t(i18nKey)}</span>`;
    item.addEventListener('pointerdown', (e) => startDrag(e, shape));
    grid.appendChild(item);
  }

  paletteEl.appendChild(grid);
}

export function refreshPaletteLabels() {
  if (!paletteEl) return;
  paletteEl.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
}

function placeShape(shapeType, screenX, screenY) {
  const defaultFn = SHAPE_DEFAULTS[shapeType];
  if (!defaultFn) return;

  hideHeroSection();

  const rect = getCanvasRect();
  const worldPos = screenToWorld(screenX - rect.left, screenY - rect.top);

  const obj = defaultFn(worldPos.x, worldPos.y);
  if (!obj) return;

  // Copy current style
  const board = getBoard();
  obj.color = board.meta?.currentColor || '#000000';
  obj.width = board.meta?.currentStrokeWidth || 4;
  obj.dash = board.meta?.currentDash || false;

  addObject(obj);
  redrawCanvas();
  saveToHistory();
}

function startDrag(e, shapeType) {
  e.preventDefault();
  dragShape = shapeType;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragStarted = false;

  document.addEventListener('pointermove', onDragMove);
  document.addEventListener('pointerup', onDragEnd);
  document.addEventListener('pointercancel', onDragCancel);
}

function positionGhost(x, y) {
  if (!dragGhost) return;
  dragGhost.style.left = x + 'px';
  dragGhost.style.top = y + 'px';
}

function onDragMove(e) {
  e.preventDefault();

  if (!dragStarted) {
    const dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
    if (dist < DRAG_THRESHOLD) return;
    dragStarted = true;

    dragGhost = document.createElement('div');
    dragGhost.className = 'shape-drag-ghost';
    dragGhost.innerHTML = SHAPE_ICONS[dragShape] || '';
    document.body.appendChild(dragGhost);
  }

  positionGhost(e.clientX, e.clientY);
}

function onDragEnd(e) {
  cleanupDragListeners();
  if (!dragShape) return;

  if (dragStarted) {
    const rect = getCanvasRect();
    const x = e.clientX;
    const y = e.clientY;

    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      placeShape(dragShape, x, y);
    }
  }

  dragShape = null;
  dragStarted = false;
  removeDragGhost();
}

function onDragCancel() {
  cleanupDragListeners();
  dragShape = null;
  dragStarted = false;
  removeDragGhost();
}

function cleanupDragListeners() {
  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragEnd);
  document.removeEventListener('pointercancel', onDragCancel);
}

function removeDragGhost() {
  if (dragGhost) {
    dragGhost.remove();
    dragGhost = null;
  }
}

export function toggleShapePalette() {
  isOpen = !isOpen;
  if (paletteEl) {
    paletteEl.classList.toggle('show', isOpen);
  }
  if (isOpen) {
    hidePropertyPanel();
    document.getElementById('recordingMenu')?.classList.remove('show');
    document.getElementById('penStylePanelMobile')?.classList.remove('show');
  } else updatePropertyPanel();
}

function syncShapePaletteButtons() {
  const refs = getDomRefs();
  const desktopBtn = document.getElementById('shapePaletteBtn');
  if (desktopBtn) desktopBtn.classList.toggle('active', isOpen);
  if (refs.shapePaletteBtnMobile) refs.shapePaletteBtnMobile.classList.toggle('active', isOpen);
}

export function toggleShapePaletteWithUI() {
  toggleShapePalette();
  syncShapePaletteButtons();
}

export function closeShapePaletteWithUI() {
  if (!isOpen) return;
  isOpen = false;
  paletteEl?.classList.remove('show');
  syncShapePaletteButtons();
  updatePropertyPanel();
}

export function isShapePaletteOpen() {
  return isOpen;
}
