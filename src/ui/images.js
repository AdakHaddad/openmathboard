// OpenMathBoard — Image import, drag/drop, paste (scene-based)
// PR-102: Move imported images from DOM-only state into scene state
// PR-103: Add image move/resize/delete to history
import { getCanvasRect, getDomRefs } from '../core/state.js'; // legacy for canvas rect
import {
  getBoard, addObject, removeObject, updateObject, selectObjects, clearSelection,
  getSelectedObjectIds, getObjectById
} from '../core/scene.js';
import { t } from '../i18n/i18n.js';
import { showToast } from './toast.js';
import { hideHeroSection } from './hero.js';
import { hidePropertyPanel } from './property-panel.js';
import { redrawLive } from '../canvas/renderer.js';
import { scheduleSave } from '../core/persistence.js';
import { factories } from '../core/schema.js';
import { saveToHistory } from '../core/history.js';

export function setupDropZone() {
  const refs = getDomRefs();

  refs.canvasContainer.addEventListener('dragenter', (e) => {
    e.preventDefault();
    refs.dropZone.classList.add('active');
  });

  refs.canvasContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  refs.canvasContainer.addEventListener('dragleave', (e) => {
    if (!refs.canvasContainer.contains(e.relatedTarget)) {
      refs.dropZone.classList.remove('active');
    }
  });

  refs.canvasContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    refs.dropZone.classList.remove('active');

    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type.startsWith('image/')) {
      loadImageFile(files[0]);
    }
  });
}

export function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file && file.type.startsWith('image/')) {
    loadImageFile(file);
  }
  e.target.value = '';
}

function loadImageFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    addImageToScene(e.target.result, file.name);
  };
  reader.readAsDataURL(file);
}

export function addImageToScene(src, originalName = 'image') {
  hideHeroSection();

  const canvasRect = getCanvasRect();
  const refs = getDomRefs();

  const img = new Image();
  img.src = src;

  img.onload = () => {
    const maxWidth = canvasRect.width * 0.8;
    const maxHeight = canvasRect.height * 0.8;
    let width = img.naturalWidth;
    let height = img.naturalHeight;

    if (width > maxWidth) {
      height = (maxWidth / width) * height;
      width = maxWidth;
    }
    if (height > maxHeight) {
      width = (maxHeight / height) * width;
      height = maxHeight;
    }

    // Create image object in scene state (world coordinates)
    // Convert screen position (20, 20) to world coordinates
    const camera = getBoard().camera;
    const worldX = (20 / camera.zoom) + camera.x;
    const worldY = (20 / camera.zoom) + camera.y;
    const worldWidth = width / camera.zoom;
    const worldHeight = height / camera.zoom;

    const imageObj = factories.image(
      src,
      worldX, worldY,
      worldWidth, worldHeight,
      img.naturalWidth, img.naturalHeight
    );

    addObject(imageObj);
    selectObjects([imageObj.id]);
    scheduleSave();
    redrawLive();
    saveToHistory(); // PR-103: Add to history
    showToast(t('toastImageAdded'));
  };
}

export function selectImageObject(objectId) {
  const obj = getObjectById(objectId);
  if (!obj || obj.type !== 'image') return false;

  selectObjects([objectId]);
  redrawLive();
  return true;
}

export function findImageObjectAtPoint(screenX, screenY) {
  if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return null;

  // Convert screen to world
  const camera = getBoard().camera;
  const worldX = (screenX / camera.zoom) + camera.x;
  const worldY = (screenY / camera.zoom) + camera.y;

  // Search from top to bottom
  const objects = getBoard().objects;
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i];
    if (obj.type !== 'image') continue;

    // Check if point is inside image bounds
    if (worldX >= obj.x && worldX <= obj.x + obj.width &&
        worldY >= obj.y && worldY <= obj.y + obj.height) {
      return obj;
    }
  }
  return null;
}

export function deleteImageObject(objectId) {
  const obj = getObjectById(objectId);
  if (!obj || obj.type !== 'image') return false;

  removeObject(objectId);
  clearSelection();
  scheduleSave();
  redrawLive();
  saveToHistory(); // PR-103: Add to history
  showToast(t('toastImageRemoved'));
  return true;
}

export function moveImageObject(objectId, deltaX, deltaY) {
  const obj = getObjectById(objectId);
  if (!obj || obj.type !== 'image') return false;

  updateObject(objectId, {
    x: obj.x + deltaX,
    y: obj.y + deltaY,
  });
  scheduleSave();
  return true;
}

// For history tracking, we need a version that saves to history after move
export function moveImageObjectWithHistory(objectId, deltaX, deltaY) {
  const result = moveImageObject(objectId, deltaX, deltaY);
  if (result) saveToHistory();
  return result;
}

export function resizeImageObject(objectId, newWidth, newHeight, anchor = 'br') {
  const obj = getObjectById(objectId);
  if (!obj || obj.type !== 'image') return false;

  let newX = obj.x;
  let newY = obj.y;

  if (anchor.includes('w')) newX = obj.x + obj.width - newWidth;
  if (anchor.includes('n')) newY = obj.y + obj.height - newHeight;

  updateObject(objectId, {
    x: newX,
    y: newY,
    width: newWidth,
    height: newHeight,
  });
  scheduleSave();
  return true;
}

// For history tracking
export function resizeImageObjectWithHistory(objectId, newWidth, newHeight, anchor = 'br') {
  const result = resizeImageObject(objectId, newWidth, newHeight, anchor);
  if (result) saveToHistory();
  return result;
}

export function setupClipboard() {
  document.addEventListener('paste', async (e) => {
    const items = e.clipboardData.items;

    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const blob = item.getAsFile();
        const reader = new FileReader();
        reader.onload = (ev) => addImageToScene(ev.target.result, 'clipboard');
        reader.readAsDataURL(blob);
        return;
      }
    }
  });
}

/**
 * Render all image objects to canvas (for unified rendering)
 * Used by renderer.js for canvas/export/recording
 */
export function renderImageObjects(ctx, camera) {
  const objects = getBoard().objects;
  for (const obj of objects) {
    if (obj.type !== 'image') continue;

    // Convert world to screen
    const sx = (obj.x - camera.x) * camera.zoom;
    const sy = (obj.y - camera.y) * camera.zoom;
    const sw = obj.width * camera.zoom;
    const sh = obj.height * camera.zoom;

    // Create or reuse image element
    let imgEl = obj._imgEl;
    if (!imgEl) {
      imgEl = new Image();
      imgEl.src = obj.src;
      obj._imgEl = imgEl;
    }

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      ctx.drawImage(imgEl, sx, sy, sw, sh);
    }

    // Draw selection outline if selected
    const selectedIds = getSelectedObjectIds();
    if (selectedIds.includes(obj.id)) {
      ctx.save();
      ctx.strokeStyle = '#0066ff';
      ctx.lineWidth = 2 / camera.zoom;
      ctx.setLineDash([5 / camera.zoom, 5 / camera.zoom]);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.restore();
    }
  }
}
