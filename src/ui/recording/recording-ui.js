// OpenMathBoard — Recording UI state management
// PR-110: Split from recording.js
import { closeShapePaletteWithUI } from '../palette.js';
import { hidePropertyPanel, updatePropertyPanel } from '../property-panel.js';
import { t } from '../../i18n/i18n.js';
import { getRecorderState, getTimerId, setTimerId, clearTimer } from './recording-core.js';

function elements() {
	const menu = document.getElementById('recordingMenu');
	if (!menu) return null;
	return {
		buttons: [document.getElementById('recordBtn'), document.getElementById('recordBtnMobile')].filter(Boolean),
		menuTimer: menu.querySelector('#recordingMenuTimer'),
		micToggle: menu.querySelector('#recordMicToggle'),
		faceToggle: menu.querySelector('#recordFaceToggle'),
		startBtn: menu.querySelector('#recordStartBtn'),
		activeControls: menu.querySelector('#recordActiveControls'),
		pauseBtn: menu.querySelector('#recordPauseBtn'),
		stopBtn: menu.querySelector('#recordStopBtn'),
		discardBtn: menu.querySelector('#recordDiscardBtn'),
		result: menu.querySelector('#recordResult'),
		resultPreview: menu.querySelector('#recordResultPreview'),
		resultDiscardBtn: menu.querySelector('#recordResultDiscardBtn'),
		download: menu.querySelector('#recordDownloadLink'),
		status: menu.querySelector('#recordingStatus')
	};
}

function closeOtherMenus() {
	closeShapePaletteWithUI();
	hidePropertyPanel();
	document.getElementById('penStylePanelMobile')?.classList.remove('show');
	document.getElementById('menuDropdown')?.classList.remove('show');
	document.querySelectorAll('.color-dropdown, .stroke-dropdown').forEach(el => el.classList.remove('show'));
}

export function setRecordingUi(recording) {
	const { buttons, micToggle, faceToggle, startBtn, activeControls, result } = elements();
	if (!buttons) return;
	
	buttons.forEach(button => {
		button.classList.toggle('recording', recording);
		button.title = recording ? t('recordPause') : t('recordLesson');
	});
	document.body.classList.toggle('recording-active', recording);
	if (!recording) {
		document.body.classList.remove('recording-paused');
		const { pauseBtn } = elements();
		pauseBtn?.classList.remove('resume');
	}
	micToggle.disabled = recording && !getRecorderState().hasMediaStream;
	faceToggle.disabled = recording;
	startBtn.hidden = recording;
	activeControls.hidden = !recording;
	if (recording) result.hidden = true;
}

export function updateTimer() {
	const { pauseBtn } = elements();
	const state = getRecorderState();
	const now = state.pausedAt || Date.now();
	const elapsed = Math.floor((now - state.startedAt - state.totalPausedMs) / 1000);
	const value = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
	const { buttons, menuTimer } = elements();
	buttons?.forEach(button => {
		const time = button.querySelector('.record-time');
		if (time) time.textContent = value;
	});
	if (menuTimer) menuTimer.textContent = value;
}

export function setPausedUI(paused) {
	const { pauseBtn, buttons } = elements();
	if (!pauseBtn || !buttons) return;
	
	if (paused) {
		pauseBtn.textContent = t('recordResume');
		pauseBtn.classList.add('resume');
		buttons.forEach(button => {
			button.classList.add('paused');
			button.title = t('recordPaused');
		});
		document.body.classList.add('recording-paused');
	} else {
		pauseBtn.textContent = t('recordPause');
		pauseBtn.classList.remove('resume');
		buttons.forEach(button => {
			button.classList.remove('paused');
			button.title = t('recordPause');
		});
		document.body.classList.remove('recording-paused');
	}
}

export function setStoppingUI(stopping) {
	const { stopBtn } = elements();
	if (stopBtn) stopBtn.disabled = stopping;
}

export function setDiscardingUI(discarding) {
	const { discardBtn } = elements();
	if (discardBtn) discardBtn.disabled = discarding;
}

export function showResult(blob, url, mimeType) {
	const { result, resultPreview, download, startBtn } = elements();
	if (!result) return;
	
	resultPreview.src = url;
	resultPreview.currentTime = 0;
	download.href = url;
	download.download = `openmathboard-${new Date().toISOString().replace(/[:.]/g, '-')}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
	result.hidden = false;
	download.hidden = false;
	elements().startBtn.hidden = true;
}

export function hideResult() {
	const { result, resultPreview, download, startBtn } = elements();
	if (!result) return;
	
	resultPreview.pause();
	resultPreview.removeAttribute('src');
	resultPreview.load();
	URL.revokeObjectURL(resultPreview.src);
	result.hidden = true;
	download.hidden = true;
	download.removeAttribute('href');
	elements().startBtn.hidden = false;
}

export function acceptResultDownload() {
	setTimeout(() => {
		const { result, startBtn } = elements();
		if (result) result.hidden = true;
		if (startBtn) startBtn.hidden = false;
		const menu = document.getElementById('recordingMenu');
		if (menu) menu.classList.remove('show');
	}, 0);
}

export function toggleMenu() {
	const menu = document.getElementById('recordingMenu');
	const state = getRecorderState();
	if (!menu) return;
	
	const opening = !menu.classList.contains('show');
	if (opening) closeOtherMenus();
	menu.classList.toggle('show', opening);
	if (opening && !state.recorder && elements().faceToggle?.checked) {
		// Face toggle handled in main module
	}
	if (!opening && !state.recorder) updatePropertyPanel();
}

export function setupGlobalListeners(onTogglePause, onStopRecording, onDiscardRecording, onDiscardResult, onAcceptResult) {
	const menu = document.getElementById('recordingMenu');
	const { buttons, pauseBtn, stopBtn, discardBtn, resultDiscardBtn, download } = elements();
	
	buttons?.forEach(button => button.addEventListener('click', event => {
		event.stopPropagation();
		if (!getRecorderState().recorder) {
			toggleMenu();
			return;
		}
		if (getRecorderState().recorder?.state === 'recording') onTogglePause();
		closeOtherMenus();
		menu.classList.add('show');
	}));
	
	pauseBtn?.addEventListener('click', onTogglePause);
	stopBtn?.addEventListener('click', onStopRecording);
	discardBtn?.addEventListener('click', onDiscardRecording);
	resultDiscardBtn?.addEventListener('click', onDiscardResult);
	download?.addEventListener('click', onAcceptResult);
	
	// Mic toggle during recording
	const micToggle = elements().micToggle;
	micToggle?.addEventListener('change', event => {
		const state = getRecorderState();
		if (!state.recorder) return;
		state.mediaStream?.getAudioTracks().forEach(track => { track.enabled = event.target.checked; });
	});
	
	// Close menu on outside click
	document.addEventListener('click', event => {
		if (menu && !menu.contains(event.target) && !event.target.closest('.record-toolbar-btn') && menu.classList.contains('show')) {
			menu.classList.remove('show');
			if (!getRecorderState().recorder) updatePropertyPanel();
		}
	});
	
	// Before unload
	window.addEventListener('beforeunload', event => {
		const state = getRecorderState();
		if (state.recorder && state.recorder.state !== 'inactive') {
			event.preventDefault();
			event.returnValue = '';
		}
	});
	
	// Page hide
	window.addEventListener('pagehide', () => {
		const state = getRecorderState();
		if (state.recorder) {
			// Force stop recording
			state.recorder.stop();
		}
	});
}

export function startTimer() {
	const timerId = setInterval(updateTimer, 1000);
	setTimerId(timerId);
}

export function stopTimer() {
	clearTimer();
}
