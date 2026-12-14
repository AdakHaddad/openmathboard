// OpenMathBoard — IndexedDB persistence (boards + blobs) with localStorage migration
// PR-107, PR-108
import { getBoard, setBoard, getHistoryStack, getHistoryIndex } from './scene.js';
import { validateBoard, migrateBoard, SCHEMA_VERSION, createBoard } from './schema.js';
import { trackEvent } from './telemetry.js';

const DB_NAME = 'openmathboard';
const DB_VERSION = 1;
const STORE_BOARDS = 'boards';
const STORE_BLOBS = 'blobs';
const LEGACY_KEY = 'openmathboard.canvas.v2';

let dbPromise = null;
let saveTimer = null;
let dirty = false;
let lifecycleSetup = false;
let saveStatus = 'saved';
const statusListeners = new Set();

const DEBOUNCE_MS = 2000;

function setSaveStatus(status) {
  if (saveStatus === status) return;
  saveStatus = status;
  for (const listener of statusListeners) listener(status);
}

export function subscribeSaveStatus(listener) {
  statusListeners.add(listener);
  listener(saveStatus);
  return () => statusListeners.delete(listener);
}

export function getDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_BOARDS)) {
        db.createObjectStore(STORE_BOARDS, { keyPath: 'meta.id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

/**
 * Save current board state to IndexedDB (debounced)
 */
export function scheduleSave() {
  dirty = true;
  setSaveStatus('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveState();
  }, DEBOUNCE_MS);
}

async function saveState() {
  try {
    const db = await getDB();
    const board = getBoard();
    board.meta.updatedAt = Date.now();

    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    dirty = false;
    setSaveStatus('saved');
    return true;
  } catch (error) {
    trackEvent('indexeddb_save_failed', { errorType: error?.name || 'Error' }, 'error');
    setSaveStatus('error');
    return false;
  }
}

/** Flush a pending debounced write before Safari backgrounds or unloads. */
export function flushSave() {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  return dirty ? saveState() : Promise.resolve(true);
}

/**
 * Load a board by ID from IndexedDB
 */
export async function loadBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readonly');
    const store = tx.objectStore(STORE_BOARDS);
    const board = await new Promise((resolve, reject) => {
      const req = store.get(boardId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!board) return false;

    // Validate and migrate if needed
    const validation = validateBoard(board);
    if (!validation.valid) {
      const migrated = migrateBoard(board);
      setBoard(migrated);
    } else {
      setBoard(board);
    }
    return true;
  } catch (error) {
    trackEvent('indexeddb_load_failed', { errorType: error?.name || 'Error' }, 'error');
    return false;
  }
}

/**
 * List all boards from IndexedDB
 */
export async function listBoards() {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readonly');
    const store = tx.objectStore(STORE_BOARDS);
    const boards = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return boards.map(b => ({
      id: b.meta.id,
      title: b.meta.title,
      createdAt: b.meta.createdAt,
      updatedAt: b.meta.updatedAt,
      thumbnail: b.meta.thumbnail,
      objectCount: b.objects?.length || 0,
    }));
  } catch {
    return [];
  }
}

/**
 * Delete a board from IndexedDB
 */
export async function deleteBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    await new Promise((resolve, reject) => {
      const req = store.delete(boardId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}


/**
 * Duplicate a board
 */
export async function duplicateBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readonly');
    const store = tx.objectStore(STORE_BOARDS);
    const board = await new Promise((resolve, reject) => {
      const req = store.get(boardId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!board) return { success: false, error: 'Board not found' };

    // Create duplicate with new ID and updated title
    const newBoard = { ...board };
    newBoard.meta = { ...board.meta };
    newBoard.meta.id = crypto.randomUUID();
    newBoard.meta.title = board.meta.title + ' (copy)';
    newBoard.meta.createdAt = Date.now();
    newBoard.meta.updatedAt = Date.now();
    
    // Deep copy objects array
    newBoard.objects = board.objects.map(obj => ({ ...obj, id: crypto.randomUUID() }));

    const tx2 = db.transaction(STORE_BOARDS, 'readwrite');
    const store2 = tx2.objectStore(STORE_BOARDS);
    await new Promise((resolve, reject) => {
      const req = store2.put(newBoard);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return { success: true, board: newBoard };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Update board title
 */
export async function updateBoardTitle(boardId, newTitle) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    const board = await new Promise((resolve, reject) => {
      const req = store.get(boardId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!board) return { success: false, error: 'Board not found' };

    board.meta.title = newTitle;
    board.meta.updatedAt = Date.now();

    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    // If this is the current board, update local state
    const { getBoard } = await import('./scene.js');
    const currentBoard = getBoard();
    if (currentBoard.meta.id === boardId) {
      const { setBoard } = await import('./scene.js');
      setBoard(board);
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Soft delete (move to trash) - marks board as trashed
 */
export async function trashBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    const board = await new Promise((resolve, reject) => {
      const req = store.get(boardId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!board) return { success: false, error: 'Board not found' };

    board.meta.trashed = true;
    board.meta.trashedAt = Date.now();
    board.meta.updatedAt = Date.now();

    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Restore board from trash
 */
export async function restoreTrashedBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    const board = await new Promise((resolve, reject) => {
      const req = store.get(boardId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!board) return { success: false, error: 'Board not found' };

    board.meta.trashed = false;
    board.meta.trashedAt = null;
    board.meta.updatedAt = Date.now();

    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * List trashed boards
 */
export async function listTrashedBoards() {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readonly');
    const store = tx.objectStore(STORE_BOARDS);
    const boards = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return boards
      .filter(b => b.meta.trashed)
      .map(b => ({
        id: b.meta.id,
        title: b.meta.title,
        createdAt: b.meta.createdAt,
        updatedAt: b.meta.updatedAt,
        trashedAt: b.meta.trashedAt,
        thumbnail: b.meta.thumbnail,
        objectCount: b.objects?.length || 0,
      }))
      .sort((a, b) => b.trashedAt - a.trashedAt);
  } catch {
    return [];
  }
}

/**
 * Permanently delete a board (hard delete)
 */
export async function permanentlyDeleteBoard(boardId) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    await new Promise((resolve, reject) => {
      const req = store.delete(boardId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return { success: true };
  } catch {
    return { success: false, error: 'Failed to delete board' };
  }
}

/**
 * Empty trash (permanently delete all trashed boards)
 */
export async function emptyTrash() {
  try {
    const boards = await listTrashedBoards();
    for (const board of boards) {
      await permanentlyDeleteBoard(board.id);
    }
    return { success: true, count: boards.length };
  } catch (error) {
    return { success: false, error: error.message };
  }
}


/**
 * Store a blob (image, recording chunk) in IndexedDB
 */
export async function storeBlob(id, blob) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    const store = tx.objectStore(STORE_BLOBS);
    await new Promise((resolve, reject) => {
      const req = store.put({ id, blob, createdAt: Date.now() });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Retrieve a blob from IndexedDB
 */
export async function getBlob(id) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);
    const result = await new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return result?.blob || null;
  } catch {
    return null;
  }
}

/**
 * Delete a blob from IndexedDB
 */
export async function deleteBlob(id) {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    const store = tx.objectStore(STORE_BLOBS);
    await new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}

export function setupPersistenceLifecycle() {
  if (lifecycleSetup) return;
  lifecycleSetup = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
  });
  window.addEventListener('pagehide', flushSave);
}

/**
 * Migrate existing localStorage board to IndexedDB on first launch
 * PR-108
 */
export async function migrateLegacyState() {
  const migrated = sessionStorage.getItem('omb.migrated.v1');
  if (migrated) return true; // Already migrated this session

  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return true; // Nothing to migrate

    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.strokes)) return true;

    // Convert legacy strokes to new schema objects
    const board = createBoard('Migrated Board');
    board.camera = data.camera || { x: 0, y: 0, zoom: 1 };

    for (const stroke of data.strokes) {
      if (stroke.type === 'freehand' && stroke.points && stroke.points.length > 0) {
        board.objects.push({
          ...stroke,
          id: crypto.randomUUID(),
          createdAt: stroke.createdAt || Date.now(),
          updatedAt: stroke.updatedAt || Date.now(),
          color: stroke.color || '#000000',
          width: stroke.width || 4,
          dash: stroke.dash || false,
          fill: stroke.fill || 'none',
        });
      } else if (stroke.type && stroke.type !== 'freehand') {
        // Already a shape
        board.objects.push({
          ...stroke,
          id: crypto.randomUUID(),
          createdAt: stroke.createdAt || Date.now(),
          updatedAt: stroke.updatedAt || Date.now(),
          color: stroke.color || '#000000',
          width: stroke.width || 4,
          dash: stroke.dash || false,
          fill: stroke.fill || 'none',
        });
      }
    }

    // Save to IndexedDB
    const db = await getDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    const store = tx.objectStore(STORE_BOARDS);
    await new Promise((resolve, reject) => {
      const req = store.put(board);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    // Load the migrated board
    setBoard(board);

    // Clear legacy storage
    localStorage.removeItem(LEGACY_KEY);
    sessionStorage.setItem('omb.migrated.v1', 'true');

    trackEvent('legacy_migration_completed', { objectCount: board.objects.length });
    return true;
  } catch (error) {
    trackEvent('legacy_migration_failed', { errorType: error?.name || 'Error' }, 'error');
    return false;
  }
}

/**
 * Initialize persistence on app startup
 */
export async function initPersistence() {
  // Try to load most recent board from IndexedDB
  const boards = await listBoards();
  if (boards.length > 0) {
    // Load the most recently updated board
    const latest = boards.sort((a, b) => b.updatedAt - a.updatedAt)[0];
    await loadBoard(latest.id);
    return true;
  }

  // Fallback to legacy migration
  await migrateLegacyState();

  // If still empty, create a new board
  const board = getBoard();
  if (board.objects.length === 0) {
    setBoard(createBoard());
  }

  return true;
}

/**
 * Save board as a named file (.openmathboard)
 * PR-106
 */
export async function exportBoardFile(boardId = null) {
  const board = boardId ? await loadBoard(boardId) || getBoard() : getBoard();
  const blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${board.meta.title || 'board'}.openmathboard`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Import board from a .openmathboard file
 * PR-106
 */
export async function importBoardFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const board = JSON.parse(e.target.result);
        const validation = validateBoard(board);
        if (!validation.valid) {
          throw new Error(validation.errors.join(', '));
        }
        // Generate new ID for imported board
        board.meta.id = crypto.randomUUID();
        board.meta.title = board.meta.title + ' (imported)';
        board.meta.createdAt = Date.now();
        board.meta.updatedAt = Date.now();

        const db = await getDB();
        const tx = db.transaction(STORE_BOARDS, 'readwrite');
        const store = tx.objectStore(STORE_BOARDS);
        await new Promise((res, rej) => {
          const req = store.put(board);
          req.onsuccess = () => res(req.result);
          req.onerror = () => rej(req.error);
        });

        setBoard(board);
        resolve({ success: true, board });
      } catch (error) {
        resolve({ success: false, error: error.message });
      }
    };
    reader.readAsText(file);
  });
}

/**
 * Keep last-known-good snapshot for recovery
 * PR-109
 */
export async function createSnapshot(boardId = null) {
  const board = boardId ? await loadBoard(boardId) || getBoard() : getBoard();
  const snapshotId = `snapshot_${board.meta.id}_${Date.now()}`;
  await storeBlob(snapshotId, new Blob([JSON.stringify(board)], { type: 'application/json' }));
  return snapshotId;
}

/**
 * List available snapshots for a board
 */
export async function listSnapshots(boardId) {
  const db = await getDB();
  const tx = db.transaction(STORE_BLOBS, 'readonly');
  const store = tx.objectStore(STORE_BLOBS);
  const all = await new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return all
    .filter(b => b.id.startsWith(`snapshot_${boardId}_`))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(b => ({ id: b.id, createdAt: b.createdAt }));
}

/**
 * Restore from snapshot
 */
export async function restoreSnapshot(snapshotId) {
  const blob = await getBlob(snapshotId);
  if (!blob) return { success: false, error: 'Snapshot not found' };

  try {
    const text = await blob.text();
    const board = JSON.parse(text);
    const validation = validateBoard(board);
    if (!validation.valid) {
      throw new Error(validation.errors.join(', '));
    }
    setBoard(board);
    await saveState();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Legacy loadState for backward compatibility
 * Loads from localStorage (old format) - kept for compatibility during transition
 */
export function loadState() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return false;

    const data = JSON.parse(raw);
    if (!data || data.version !== 2) return false;

    // This is the old format - we delegate to migrateLegacyState for proper handling
    // But for backward compatibility, we'll do a simple load here
    if (Array.isArray(data.strokes) && data.strokes.length > 0) {
      // Note: This won't work perfectly with the new scene-based state
      // The proper way is to use migrateLegacyState() or initPersistence()
      console.warn('loadState() is deprecated, use initPersistence() instead');
    }

    if (data.camera) {
      const { updateCamera } = require('./scene.js');
      updateCamera(data.camera);
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Clear saved state (legacy)
 */
export function clearSavedState() {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
