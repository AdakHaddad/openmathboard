// OpenMathBoard v3 — Board Manager UI
// PR-107: Board list, thumbnails, multi-board support
import { getBoard, getDomRefs, setBoard } from '../core/scene.js';
import { listBoards, loadBoard, deleteBoard, flushSave, duplicateBoard, updateBoardTitle, trashBoard, restoreTrashedBoard, listTrashedBoards, permanentlyDeleteBoard, emptyTrash } from '../core/persistence.js';
import { createBoard } from '../core/schema.js';
import { getDB } from '../core/persistence.js';
import { getObjectBounds } from '../core/schema.js';
import { redrawCanvas } from '../canvas/renderer.js';
import { saveToHistory } from '../core/history.js';
import { clearSelection } from '../interaction/selection.js';
import { hideHeroSection, initHero } from './hero.js';
import { makeBottomSheetDismissible } from './bottom-sheet.js';
import { showToast } from './toast.js';
import { t } from '../i18n/i18n.js';

let boardListSheet = null;
let boardListInitialized = false;
let isLoadingBoard = false;

/**
 * Generate a thumbnail for the current board
 * Returns a data URL for the thumbnail
 */
export async function generateThumbnail(board = null, width = 200, height = 150) {
  const b = board || getBoard();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Fill with white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Calculate bounds of all objects
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let hasObjects = false;

  for (const obj of b.objects) {
    const bounds = getObjectBounds(obj);
    if (bounds) {
      hasObjects = true;
      minX = Math.min(minX, bounds.x);
      minY = Math.min(minY, bounds.y);
      maxX = Math.max(maxX, bounds.x + bounds.width);
      maxY = Math.max(maxY, bounds.y + bounds.height);
    }
  }

  if (!hasObjects) {
    return canvas.toDataURL('image/png');
  }

  // Calculate scale to fit all objects with padding
  const objWidth = maxX - minX;
  const objHeight = maxY - minY;
  const padding = 20;
  const scaleX = (width - padding * 2) / Math.max(1, objWidth);
  const scaleY = (height - padding * 2) / Math.max(1, objHeight);
  const scale = Math.min(scaleX, scaleY, 1);

  // Center the content
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const translateX = width / 2 - centerX * scale;
  const translateY = height / 2 - centerY * scale;

  ctx.save();
  ctx.translate(translateX, translateY);
  ctx.scale(scale, scale);

  // Render all objects
  for (const obj of b.objects) {
    renderObjectForThumbnail(ctx, obj);
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * Render a single object for thumbnail (simplified rendering)
 */
function renderObjectForThumbnail(ctx, obj) {
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.width;
  ctx.setLineDash(obj.dash ? [8, 6] : []);

  switch (obj.type) {
    case 'freehand':
      if (obj.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(obj.points[0].x, obj.points[0].y);
        for (let i = 1; i < obj.points.length; i++) {
          ctx.lineTo(obj.points[i].x, obj.points[i].y);
        }
        ctx.stroke();
      }
      break;

    case 'line':
    case 'arrow':
      ctx.beginPath();
      ctx.moveTo(obj.x1, obj.y1);
      ctx.lineTo(obj.x2, obj.y2);
      ctx.stroke();
      break;

    case 'circle':
      ctx.beginPath();
      ctx.arc(obj.cx, obj.cy, obj.r, 0, Math.PI * 2);
      ctx.stroke();
      if (obj.fill !== 'none') {
        ctx.fillStyle = obj.color;
        ctx.globalAlpha = obj.fill === 'solid' ? 0.3 : 0.1;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      break;

    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(obj.cx, obj.cy, obj.rx, obj.ry, obj.rotation, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'parabola':
      renderParabolaThumbnail(ctx, obj);
      break;

    case 'sine':
    case 'cosine':
      renderSineThumbnail(ctx, obj);
      break;

    case 'axes':
      ctx.beginPath();
      ctx.moveTo(obj.ox - obj.xLen, obj.oy);
      ctx.lineTo(obj.ox + obj.xLen, obj.oy);
      ctx.moveTo(obj.ox, obj.oy - obj.yLen);
      ctx.lineTo(obj.ox, obj.oy + obj.yLen);
      ctx.stroke();
      break;

    case 'image':
      // Skip images in thumbnail for performance
      break;
  }
}

function renderParabolaThumbnail(ctx, obj) {
  const steps = 50;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = obj.xMin + t * (obj.xMax - obj.xMin);
    const y = obj.a * (x - obj.h) ** 2 + obj.k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function renderSineThumbnail(ctx, obj) {
  const steps = 100;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = obj.xMin + t * (obj.xMax - obj.xMin);
    const y = obj.A * Math.sin(obj.B * (x - obj.C)) + obj.D;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * Create the board list sheet UI
 */
function createBoardListSheet() {
  if (boardListSheet) return boardListSheet;

  const sheet = document.createElement('div');
  sheet.id = 'boardListSheet';
  sheet.className = 'board-list-sheet';
  sheet.innerHTML = `
    <div class="board-list-header">
      <h3 data-i18n="boardListTitle">Boards</h3>
      <button id="boardListCloseBtn" class="board-list-close" aria-label="Close">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
    <div class="board-list-toolbar">
      <button id="newBoardBtn" class="board-list-btn primary" data-i18n="newBoard">New Board</button>
    </div>
    <div class="board-list-content" id="boardListContent">
      <div class="board-list-loading" data-i18n="loadingBoards">Loading boards...</div>
    </div>
  `;

  document.body.appendChild(sheet);
  boardListSheet = sheet;

  // Initialize bottom sheet behavior
  makeBottomSheetDismissible(sheet, () => hideBoardList());

  // Setup event listeners
  setupBoardListEvents(sheet);

  return sheet;
}

/**
 * Setup event listeners for board list
 */
function setupBoardListEvents(sheet) {
  // Close button
  const closeBtn = sheet.querySelector('#boardListCloseBtn');
  closeBtn?.addEventListener('click', () => hideBoardList());

  // New board button
  const newBoardBtn = sheet.querySelector('#newBoardBtn');
  newBoardBtn?.addEventListener('click', async () => {
    await createNewBoard();
    hideBoardList();
  });

  // Click outside to close (on desktop)
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) hideBoardList();
  });
}

/**
 * Show the board list sheet
 */
export async function showBoardList() {
  const sheet = createBoardListSheet();
  await refreshBoardList();
  sheet.classList.add('show');
  
  // Focus for accessibility
  const closeBtn = sheet.querySelector('#boardListCloseBtn');
  closeBtn?.focus();
}

/**
 * Hide the board list sheet
 */
export function hideBoardList() {
  boardListSheet?.classList.remove('show');
}

/**
 * Refresh the board list from IndexedDB
 */
export async function refreshBoardList() {
  if (!boardListSheet) return;

  const content = boardListSheet.querySelector('#boardListContent');
  if (!content) return;

  content.innerHTML = `<div class="board-list-loading" data-i18n="loadingBoards">${t('loadingBoards')}</div>`;

  try {
    const boards = await listBoards();
    const currentBoard = getBoard();
    const currentId = currentBoard.meta.id;

    if (boards.length === 0) {
      content.innerHTML = `
        <div class="board-list-empty">
          <p data-i18n="noBoardsYet">${t('noBoardsYet')}</p>
          <button id="firstBoardBtn" class="board-list-btn primary" data-i18n="createFirstBoard">${t('createFirstBoard')}</button>
        </div>
      `;
      content.querySelector('#firstBoardBtn')?.addEventListener('click', async () => {
        await createNewBoard();
        hideBoardList();
      });
      return;
    }

    content.innerHTML = boards.map(board => {
      const isCurrent = board.id === currentId;
      const updated = new Date(board.updatedAt).toLocaleString();
      const thumbnail = board.thumbnail || '';
      
      return `
        <div class="board-item${isCurrent ? ' current' : ''}${board.trashed ? ' trashed' : ''}" data-board-id="${board.id}"${board.trashed ? ' data-trashed="true"' : ''}>
          <div class="board-thumbnail">
            ${thumbnail ? `<img src="${thumbnail}" alt="${escapeHtml(board.title)}">` : `<div class="board-thumbnail-placeholder" data-i18n="emptyBoard">${t('emptyBoard')}</div>`}
            ${isCurrent ? '<span class="board-current-badge" data-i18n="currentBoard">Current</span>' : ''}
          </div>
          <div class="board-info">
            <div class="board-title">${escapeHtml(board.title)}</div>
            <div class="board-meta">
              <span>${board.objectCount} objects</span>
              <span>•</span>
              <span>${updated}</span>
            </div>
          </div>
          <div class="board-actions">
            ${!isCurrent ? `<button class="board-action-btn load-btn" data-action="load" data-i18n-title="loadBoard">${t('loadBoard')}</button>` : ''}
            <button class="board-action-btn duplicate-btn" data-action="duplicate" data-i18n-title="duplicateBoard" title="${t('duplicateBoard')}">⎘</button>
            <button class="board-action-btn rename-btn" data-action="rename" data-i18n-title="renameBoard" title="${t('renameBoard')}">✎</button>
            ${board.trashed 
              ? `<button class="board-action-btn restore-btn" data-action="restore" data-i18n-title="restoreBoard" title="${t('restoreBoard')}">↩</button>
                 <button class="board-action-btn delete-permanently-btn" data-action="deletePermanently" data-i18n-title="deletePermanently" title="${t('deletePermanently')}">🗑</button>`
              : `<button class="board-action-btn trash-btn" data-action="trash" data-i18n-title="trashBoard" title="${t('trashBoard')}">🗑</button>`}
          </div>
        </div>
      `;
    }).join('');

    // Add event listeners for board items
    content.querySelectorAll('.board-item').forEach(item => {
      const boardId = item.dataset.boardId;
      const loadBtn = item.querySelector('[data-action="load"]');
      const duplicateBtn = item.querySelector('[data-action="duplicate"]');
      const renameBtn = item.querySelector('[data-action="rename"]');
      const trashBtn = item.querySelector('[data-action="trash"]');
      const restoreBtn = item.querySelector('[data-action="restore"]');
      const deletePermanentlyBtn = item.querySelector('[data-action="deletePermanently"]');

      loadBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await loadBoardById(boardId);
        hideBoardList();
      });

      duplicateBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const result = await duplicateBoard(boardId);
        if (result.success) {
          showToast(t('boardDuplicated'));
          await refreshBoardList();
        } else {
          showToast(t('failedToDuplicateBoard'));
        }
      });

      renameBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const item = e.target.closest('.board-item');
        const titleEl = item.querySelector('.board-title');
        const currentTitle = titleEl.textContent;
        const newTitle = prompt(t('renameBoard'), currentTitle);
        if (newTitle && newTitle.trim() !== currentTitle) {
          const result = await updateBoardTitle(boardId, newTitle.trim());
          if (result.success) {
            showToast(t('boardRenamed'));
            await refreshBoardList();
          } else {
            showToast(t('failedToRenameBoard'));
          }
        }
      });

      trashBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm(t('confirmTrashBoard'))) {
          const result = await trashBoard(boardId);
          if (result.success) {
            showToast(t('boardTrashed'));
            await refreshBoardList();
          } else {
            showToast(t('failedToTrashBoard'));
          }
        }
      });

      restoreBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const result = await restoreTrashedBoard(boardId);
        if (result.success) {
          showToast(t('boardRestored'));
          await refreshBoardList();
        } else {
          showToast(t('failedToRestoreBoard'));
        }
      });

      deletePermanentlyBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm(t('confirmDeletePermanently'))) {
          const result = await permanentlyDeleteBoard(boardId);
          if (result.success) {
            showToast(t('boardDeletedPermanently'));
            await refreshBoardList();
          } else {
            showToast(t('failedToDeletePermanently'));
          }
        }
      });

      // Click on item to load (if not current and not trashed)
      if (!item.classList.contains('current') && !item.dataset.trashed) {
        item.addEventListener('click', async () => {
          await loadBoardById(boardId);
          hideBoardList();
        });
      }
    });

    // Add trash section if there are trashed boards
    try {
      const trashedBoards = await listTrashedBoards();
      if (trashedBoards.length > 0) {
        const trashSection = document.createElement('div');
        trashSection.className = 'board-list-trash-section';
        trashSection.innerHTML = `
          <div class="board-list-trash-header">
            <h4 data-i18n="trashTitle">Trash (${trashedBoards.length})</h4>
            <div class="board-list-trash-actions">
              <button class="board-list-trash-btn restore-all" data-i18n="restoreAll">${t('restoreAll')}</button>
              <button class="board-list-trash-btn empty-trash" data-i18n="emptyTrash">${t('emptyTrash')}</button>
            </div>
          </div>
          <div class="board-list-trash-content">
            ${trashedBoards.map(board => {
              const updated = new Date(board.updatedAt).toLocaleString();
              const thumbnail = board.thumbnail || '';
              return `
                <div class="board-item trashed" data-board-id="${board.id}" data-trashed="true">
                  <div class="board-thumbnail">
                    ${thumbnail ? `<img src="${thumbnail}" alt="${escapeHtml(board.title)}">` : `<div class="board-thumbnail-placeholder" data-i18n="emptyBoard">${t('emptyBoard')}</div>`}
                  </div>
                  <div class="board-info">
                    <div class="board-title">${escapeHtml(board.title)}</div>
                    <div class="board-meta">
                      <span>${board.objectCount} objects</span>
                      <span>•</span>
                      <span>${updated}</span>
                    </div>
                  </div>
                  <div class="board-actions">
                    <button class="board-action-btn restore-btn" data-action="restore" data-i18n-title="restoreBoard" title="${t('restoreBoard')}">↩</button>
                    <button class="board-action-btn delete-permanently-btn" data-action="deletePermanently" data-i18n-title="deletePermanently" title="${t('deletePermanently')}">🗑</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
        content.appendChild(trashSection);

        // Add event listeners for trash section
        trashSection.querySelector('.restore-all').addEventListener('click', async () => {
          for (const board of trashedBoards) {
            await restoreTrashedBoard(board.id);
          }
          showToast(t('trashEmptied'));
          await refreshBoardList();
        });

        trashSection.querySelector('.empty-trash').addEventListener('click', async () => {
          if (confirm(t('confirmEmptyTrash'))) {
            const result = await emptyTrash();
            if (result.success) {
              showToast(t('trashEmptied'));
              await refreshBoardList();
            } else {
              showToast(t('failedToDeletePermanently'));
            }
          }
        });

        // Add event listeners for individual trash items
        trashSection.querySelectorAll('.board-item').forEach(item => {
          const boardId = item.dataset.boardId;
          const restoreBtn = item.querySelector('[data-action="restore"]');
          const deletePermanentlyBtn = item.querySelector('[data-action="deletePermanently"]');

          restoreBtn?.addEventListener('click', async (e) => {
            e.stopPropagation();
            const result = await restoreTrashedBoard(boardId);
            if (result.success) {
              showToast(t('boardRestored'));
              await refreshBoardList();
            } else {
              showToast(t('failedToRestoreBoard'));
            }
          });

          deletePermanentlyBtn?.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm(t('confirmDeletePermanently'))) {
              const result = await permanentlyDeleteBoard(boardId);
              if (result.success) {
                showToast(t('boardDeletedPermanently'));
                await refreshBoardList();
              } else {
                showToast(t('failedToDeletePermanently'));
              }
            }
          });
        });
      }
    } catch (error) {
      console.error('Failed to load trash:', error);
    }

  } catch (error) {
    console.error('Failed to load boards:', error);
    content.innerHTML = `<div class="board-list-error" data-i18n="failedToLoadBoards">${t('failedToLoadBoards')}</div>`;
  }
}

/**
 * Create a new board
 */
export async function createNewBoard() {
  if (isLoadingBoard) return;
  isLoadingBoard = true;

  try {
    const currentBoard = getBoard();
    
    // Save current board first if it has content
    if (currentBoard.objects.length > 0) {
      await flushSave();
    }

    // Create new board in IndexedDB
    const newBoard = createBoard('Untitled Board');
    await createBoardStore(newBoard);
    
    // Switch to new board
    setBoard(newBoard);
    
    // Reset UI
    clearSelection();
    hideHeroSection();
    redrawCanvas();
    saveToHistory();
    
    showToast(t('newBoardCreated'));
  } catch (error) {
    console.error('Failed to create board:', error);
    showToast(t('failedToCreateBoard'));
  } finally {
    isLoadingBoard = false;
  }
}

/**
 * Load a board by ID
 */
async function loadBoardById(boardId) {
  if (isLoadingBoard) return;
  isLoadingBoard = true;

  try {
    const currentBoard = getBoard();
    
    // Save current board first if it has content
    if (currentBoard.objects.length > 0) {
      await flushSave();
    }

    // Load the new board
    const success = await loadBoard(boardId);
    if (!success) {
      throw new Error('Failed to load board');
    }

    // Reset UI
    clearSelection();
    hideHeroSection();
    redrawCanvas();
    saveToHistory();
    
    showToast(t('boardLoaded'));
  } catch (error) {
    console.error('Failed to load board:', error);
    showToast(t('failedToLoadBoard'));
  } finally {
    isLoadingBoard = false;
  }
}

/**
 * Delete a board by ID
 */
async function deleteBoardById(boardId) {
  try {
    await deleteBoard(boardId);
    showToast(t('boardDeleted'));
  } catch (error) {
    console.error('Failed to delete board:', error);
    showToast(t('failedToDeleteBoard'));
  }
}

/**
 * Update thumbnail for current board
 */
export async function updateCurrentBoardThumbnail() {
  const board = getBoard();
  const thumbnail = await generateThumbnail(board);
  
  try {
    const db = await getDB();
    const tx = db.transaction('boards', 'readwrite');
    const store = tx.objectStore('boards');
    board.meta.thumbnail = thumbnail;
    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch (error) {
    console.warn('Failed to update thumbnail:', error);
  }
}

/**
 * Initialize board manager
 */
export function initBoardManager() {
  // Save thumbnail periodically
  setInterval(updateCurrentBoardThumbnail, 30000);
  
  // Save thumbnail on visibility change
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      updateCurrentBoardThumbnail();
    }
  });
}

/**
 * Escape HTML
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
