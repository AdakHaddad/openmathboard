// OpenMathBoard v3 — Toolbar setup, dropdowns, mobile menu (scene-based)
import {
  getDomRefs, getCurrentDash, getCurrentColor, getCurrentStrokeWidth,
} from '../core/scene.js';
import { setTool, setColor, setStrokeWidth, setDash } from '../interaction/tools.js';
import { TOOLS } from '../core/scene.js';
import { undo, redo, saveToHistory } from '../core/history.js';
import { redrawCanvas } from '../canvas/renderer.js';
import { copyToClipboard, saveImage } from './export.js';
import { handleFileSelect } from './images.js';
import { t } from '../i18n/i18n.js';
import { showToast } from './toast.js';
import { setLanguage, getCurrentLang, applyTranslations } from '../i18n/i18n.js';
import { toggleShapePaletteWithUI, closeShapePaletteWithUI } from './palette.js';
import { clearSelection } from '../interaction/selection.js';
import { exportBoardFile, importBoardFile } from '../core/persistence.js';
import { showBoardList } from './board-manager.js';

// Track initialization for test synchronization
let initPromiseResolve = null;
const toolbarInitPromise = new Promise(resolve => { initPromiseResolve = resolve; });
// Expose globally for e2e tests
if (typeof window !== 'undefined') window.toolbarInitPromise = toolbarInitPromise;

function safeAddEventListener(refs, key, handler) {
  const el = refs[key];
  if (el) el.addEventListener('click', handler);
  return !!el;
}

export function setupToolbarListeners() {
  const refs = getDomRefs();

  // Undo/Redo - with defensive checks
  safeAddEventListener(refs, 'undoBtn', undo);
  safeAddEventListener(refs, 'redoBtn', redo);

  // Tool buttons
  safeAddEventListener(refs, 'penBtn', () => setTool(TOOLS.PEN));
  safeAddEventListener(refs, 'eraserBtn', () => setTool(TOOLS.ERASER));
  safeAddEventListener(refs, 'selectBtn', () => setTool(TOOLS.SELECT));

  // Color picker
  safeAddEventListener(refs, 'colorBtn', (e) => {
    e.stopPropagation();
    if (refs.colorDropdown) refs.colorDropdown.classList.toggle('show');
    if (refs.strokeDropdown) refs.strokeDropdown.classList.remove('show');
  });

  document.querySelectorAll('.color-option').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const color = e.target.dataset.color;
      setColor(color);
      if (refs.colorDropdown) refs.colorDropdown.classList.remove('show');
    });
  });

  // Stroke width picker
  safeAddEventListener(refs, 'strokeBtn', (e) => {
    e.stopPropagation();
    if (refs.strokeDropdown) refs.strokeDropdown.classList.toggle('show');
    if (refs.colorDropdown) refs.colorDropdown.classList.remove('show');
  });

  document.querySelectorAll('.stroke-option').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const width = parseInt(e.currentTarget.dataset.width);
      setStrokeWidth(width);
      if (refs.strokeDropdown) refs.strokeDropdown.classList.remove('show');
    });
  });

  // Dash toggle (desktop)
  const dashBtn = document.getElementById('dashBtn');
  if (dashBtn) {
    dashBtn.addEventListener('click', () => setDash(!getCurrentDash()));
  }

  // Shape Palette toggle (desktop)
  const shapePaletteBtn = document.getElementById('shapePaletteBtn');
  if (shapePaletteBtn) {
    shapePaletteBtn.addEventListener('click', () => toggleShapePaletteWithUI());
  }

  // Close dropdowns
  document.addEventListener('click', (e) => {
    const target = e.target;
    const isDropdownClick = target.closest('.color-dropdown, .stroke-dropdown, .lang-dropdown, .menu-dropdown, .pen-style-panel, .recording-menu');
    const isPickerClick = target.closest('.color-picker, .stroke-picker, .lang-btn, .hamburger-btn, .pen-style-btn, .record-toolbar-btn');
    if (isDropdownClick || isPickerClick) return;

    if (refs.colorDropdown) refs.colorDropdown.classList.remove('show');
    if (refs.strokeDropdown) refs.strokeDropdown.classList.remove('show');
    if (refs.colorDropdownMobile) refs.colorDropdownMobile.classList.remove('show');
    if (refs.strokeDropdownMobile) refs.strokeDropdownMobile.classList.remove('show');
    const langDropdown = document.getElementById('langDropdown');
    if (langDropdown) langDropdown.classList.remove('show');
    if (refs.menuDropdown) refs.menuDropdown.classList.remove('show');
    document.getElementById('penStylePanelMobile')?.classList.remove('show');
  });

  // Import, Clear, Copy, Save
  safeAddEventListener(refs, 'importBtn', () => { if (refs.fileInput) refs.fileInput.click(); });
  safeAddEventListener(refs, 'fileInput', handleFileSelect);
  safeAddEventListener(refs, 'clearBtn', clearCanvas);
  safeAddEventListener(refs, 'copyBtn', copyToClipboard);
  safeAddEventListener(refs, 'saveBtn', saveImage);

  // Save/Load Board file
  safeAddEventListener(refs, 'saveBoardBtn', () => exportBoardFile());
  safeAddEventListener(refs, 'loadBoardBtn', () => { if (refs.boardFileInput) refs.boardFileInput.click(); });
  safeAddEventListener(refs, 'boardFileInput', (e) => importBoardFile(e.target.files[0]));

  // Board list
  safeAddEventListener(refs, 'boardListBtn', showBoardList);

  // Hero import
  if (refs.heroImportBtn) {
    refs.heroImportBtn.addEventListener('click', () => { if (refs.fileInput) refs.fileInput.click(); });
  }

  // Hamburger menu
  if (refs.menuBtn && refs.menuDropdown) {
    const syncMenuLanguage = () => {
      const value = document.getElementById('menuLanguageValue');
      if (value) value.textContent = getCurrentLang() === 'en' ? '中文' : 'English';
    };
    syncMenuLanguage();
    refs.menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeShapePaletteWithUI();
      document.getElementById('recordingMenu')?.classList.remove('show');
      document.getElementById('penStylePanelMobile')?.classList.remove('show');
      syncMenuLanguage();
      if (refs.menuDropdown) refs.menuDropdown.classList.toggle('show');
      if (refs.colorDropdown) refs.colorDropdown.classList.remove('show');
      if (refs.strokeDropdown) refs.strokeDropdown.classList.remove('show');
    });

    document.querySelectorAll('.menu-option').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (refs.menuDropdown) refs.menuDropdown.classList.remove('show');
        switch (action) {
          case 'import': if (refs.fileInput) refs.fileInput.click(); break;
          case 'clear': clearCanvas(); break;
          case 'copy': copyToClipboard(); break;
          case 'save': saveImage(); break;
          case 'saveBoard': exportBoardFile(); break;
          case 'loadBoard': if (refs.boardFileInput) refs.boardFileInput.click(); break;
          case 'boardList': showBoardList(); break;
          case 'language-toggle': {
            const lang = getCurrentLang() === 'en' ? 'zh' : 'en';
            setLanguage(lang);
            applyTranslations();
            syncMenuLanguage();
            document.querySelectorAll('.lang-option').forEach(b => {
              b.classList.toggle('active', b.dataset.lang === lang);
            });
            break;
          }
        }
      });
    });
  }

  setupMobileToolbar();
  
  // Resolve initialization promise
  if (initPromiseResolve) {
    initPromiseResolve();
    initPromiseResolve = null;
  }
}

function setupMobileToolbar() {
  const refs = getDomRefs();

  function positionMobileDropdown(btn, dropdown) {
    if (!btn || !dropdown) return;
    const rect = btn.getBoundingClientRect();
    const dropdownWidth = dropdown.offsetWidth || 150;
    let left = rect.left + (rect.width / 2) - (dropdownWidth / 2);
    const padding = 8;
    if (left < padding) left = padding;
    if (left + dropdownWidth > window.innerWidth - padding) {
      left = window.innerWidth - dropdownWidth - padding;
    }
    dropdown.style.left = left + 'px';
    dropdown.style.top = (rect.bottom + 8) + 'px';
    dropdown.style.transform = 'none';
  }

  safeAddEventListener(refs, 'undoBtnMobile', undo);
  safeAddEventListener(refs, 'redoBtnMobile', redo);
  safeAddEventListener(refs, 'penBtnMobile', () => setTool(TOOLS.PEN));

  const penStyleBtns = document.querySelectorAll('.pen-style-btn');
  const penStylePanel = document.getElementById('penStylePanelMobile');
  const syncPenStylePanel = () => {
    if (!penStylePanel) return;
    const color = getCurrentColor();
    const width = getCurrentStrokeWidth();
    const dash = getCurrentDash();
    penStylePanel.querySelectorAll('.pen-panel-color').forEach(btn => btn.classList.toggle('active', btn.dataset.color === color));
    penStylePanel.querySelectorAll('.pen-panel-width').forEach(btn => btn.classList.toggle('active', Number(btn.dataset.width) === width));
    penStylePanel.querySelectorAll('.pen-panel-dash').forEach(btn => btn.classList.toggle('active', (btn.dataset.dash === 'true') === dash));
    penStyleBtns.forEach(penStyleBtn => {
      const indicator = penStyleBtn.querySelector('.pen-style-color');
      if (indicator) indicator.style.background = color;
      const line = penStyleBtn.querySelector('.pen-style-line');
      if (line) {
        line.style.height = Math.max(2, Math.min(6, width * 0.75)) + 'px';
        line.classList.toggle('dashed', dash);
      }
    });
  };
  if (penStyleBtns.length && penStylePanel) {
    penStyleBtns.forEach(penStyleBtn => penStyleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeShapePaletteWithUI();
      document.getElementById('recordingMenu')?.classList.remove('show');
      setTool(TOOLS.PEN);
      syncPenStylePanel();
      penStylePanel.classList.toggle('show');
    }));
    penStylePanel.querySelectorAll('.pen-panel-color').forEach(btn => btn.addEventListener('click', () => {
      setColor(btn.dataset.color); syncPenStylePanel();
    }));
    penStylePanel.querySelectorAll('.pen-panel-width').forEach(btn => btn.addEventListener('click', () => {
      setStrokeWidth(Number(btn.dataset.width)); syncPenStylePanel();
    }));
    penStylePanel.querySelectorAll('.pen-panel-dash').forEach(btn => btn.addEventListener('click', () => {
      setDash(btn.dataset.dash === 'true'); syncPenStylePanel();
    }));
    syncPenStylePanel();
  }
  safeAddEventListener(refs, 'eraserBtnMobile', () => setTool(TOOLS.ERASER));
  safeAddEventListener(refs, 'selectBtnMobile', () => setTool(TOOLS.SELECT));

  if (refs.colorBtnMobile && refs.colorDropdownMobile) {
    refs.colorBtnMobile.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasShown = refs.colorDropdownMobile.classList.contains('show');
      if (refs.strokeDropdownMobile) refs.strokeDropdownMobile.classList.remove('show');
      refs.colorDropdownMobile.classList.toggle('show');
      if (!wasShown) {
        requestAnimationFrame(() => positionMobileDropdown(refs.colorBtnMobile, refs.colorDropdownMobile));
      }
    });

    refs.colorDropdownMobile.querySelectorAll('.color-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        setColor(e.target.dataset.color);
        refs.colorDropdownMobile.classList.remove('show');
      });
    });
  }

  if (refs.strokeBtnMobile && refs.strokeDropdownMobile) {
    refs.strokeBtnMobile.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasShown = refs.strokeDropdownMobile.classList.contains('show');
      if (refs.colorDropdownMobile) refs.colorDropdownMobile.classList.remove('show');
      refs.strokeDropdownMobile.classList.toggle('show');
      if (!wasShown) {
        requestAnimationFrame(() => positionMobileDropdown(refs.strokeBtnMobile, refs.strokeDropdownMobile));
      }
    });

    refs.strokeDropdownMobile.querySelectorAll('.stroke-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        setStrokeWidth(parseInt(e.currentTarget.dataset.width));
        refs.strokeDropdownMobile.classList.remove('show');
      });
    });
  }

  safeAddEventListener(refs, 'dashBtnMobile', () => setDash(!getCurrentDash()));
  safeAddEventListener(refs, 'shapePaletteBtnMobile', () => toggleShapePaletteWithUI());
}

function clearCanvas() {
  const refs = getDomRefs();
  const { getBoard } = require('../core/scene.js');
  const board = getBoard();
  if (board.objects.length === 0 && refs.imagesLayer?.children?.length === 0) return;
  if (confirm(t('confirmClear'))) {
    board.objects = [];
    if (refs.imagesLayer) refs.imagesLayer.innerHTML = '';
    redrawCanvas();
    saveToHistory();
    showToast(t('toastCanvasCleared'));
  }
}
