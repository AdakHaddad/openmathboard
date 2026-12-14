// OpenMathBoard v3 — Eraser Tool (scene-based)
// Owns the eraser interaction: scribble to erase objects under the pointer.

import {
  getIsDrawing, setIsDrawing,
  getBoard, removeObjects,
} from '../core/scene.js';
import { redrawCanvas, isPointNearObject, getObjectBounds } from '../canvas/renderer.js';
import { saveToHistory } from '../core/history.js';
import { hideHeroSection } from '../ui/hero.js';
import { redrawLive } from '../canvas/renderer.js';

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

// ============ Erase logic ============

function eraseAtPoint(pos) {
  const eraseRadius = 20;
  const board = getBoard();
  const objects = board.objects;

  const remainingObjects = objects.filter(obj => {
    if (!obj) return true;

    // Check if point is near object
    return !isPointNearObject(pos.x, pos.y, obj, eraseRadius);
  });

  if (remainingObjects.length !== objects.length) {
    const removedIds = objects
      .filter(obj => !remainingObjects.includes(obj))
      .map(obj => obj.id);
    removeObjects(removedIds);
  }
}

// ============ Eraser tool handlers ============

export function onEraserPointerDown(pos) {
  hideHeroSection();
  eraseAtPoint(pos);
  setIsDrawing(true);
  startRenderLoop();
}

export function onEraserPointerMove(pos) {
  if (!getIsDrawing()) return;
  eraseAtPoint(pos);
}

export function onEraserPointerUp() {
  if (!getIsDrawing()) return;
  setIsDrawing(false);
  stopRenderLoop();
  redrawCanvas();
  saveToHistory();
}

export function onEraserCancel() {
  if (!getIsDrawing()) return;
  setIsDrawing(false);
  stopRenderLoop();
  redrawCanvas();
}
