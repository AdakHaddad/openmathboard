// OpenMathBoard — Course Recording Entry Point
// PR-110: Main module that wires together sub-modules
import { initFace, drawFace, releaseFaceMedia, getFaceState, applyPosition as applyFacePosition } from './recording-face.js';
import { initCompositor, startComposition, stopComposition, getOutputCanvas } from './recording-compositor.js';
import { startRecording, togglePause as coreTogglePause, stopRecording as coreStopRecording, discardRecording as coreDiscardRecording, getRecorderState, setSetStatus, setTimerId, getTimerId, clearTimer, releaseMedia } from './recording-core.js';
import { setRecordingUi, updateTimer, setPausedUI, setStoppingUI, setDiscardingUI, showResult, hideResult, acceptResultDownload, toggleMenu, setupGlobalListeners, startTimer, stopTimer } from './recording-ui.js';
import { t } from '../../i18n/i18n.js';

let menu = null;

function elements() {
	if (!menu) return null;
	return {
		buttons: [document.getElementById('recordBtn'), document.getElementById('recordBtnMobile')].filter(Boolean),
		menuTimer: menu.querySelector('#recordingMenuTimer'),
		micToggle: menu.querySelector('#recordMicToggle'),
		faceToggle: menu.querySelector('#recordFaceToggle'),
		faceSettings: menu.querySelector('#recordFaceSettings'),
		livePreviewToggle: menu.querySelector('#recordLivePreviewToggle'),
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

function setStatus(message, error = false) {
	const { status } = elements();
	if (status) {
		status.textContent = message;
		status.classList.toggle('error', error);
	}
}

// Override status setter in core
setSetStatus(setStatus);

async function handleStartRecording() {
	const { micToggle, faceToggle, startBtn } = elements();
	startBtn.disabled = true;
	setStatus(t('recordRequesting'));
	
	const success = await startRecording(micToggle?.checked, faceToggle?.checked);
	if (success) {
		setRecordingUi(true);
		startTimer();
		// Permission is resolved and recording is live
		menu.classList.remove('show');
		requestAnimationFrame(applyFacePosition);
	}
	startBtn.disabled = false;
}

function handleTogglePause() {
	const state = getRecorderState();
	if (!state.recorder) return;
	
	coreTogglePause();
	
	if (state.recorder.state === 'recording') {
		// Was recording, now paused
		stopTimer();
		setPausedUI(true);
		setStatus(t('recordPaused'));
	} else if (state.recorder.state === 'paused') {
		// Was paused, now recording
		startTimer();
		setPausedUI(false);
		setStatus(t('recordRecording'));
		menu.classList.remove('show');
		requestAnimationFrame(applyFacePosition);
	}
}

async function handleStopRecording() {
	setStoppingUI(true);
	setStatus(t('recordPreparing'));
	coreStopRecording();
}

function handleDiscardRecording() {
	if (!getRecorderState().recorder || !confirm(t('recordDiscardConfirm'))) return;
	setDiscardingUI(true);
	coreDiscardRecording();
}

function handleDiscardResult() {
	if (!getRecorderState().resultUrl || !confirm(t('recordDiscardConfirm'))) return;
	const { resultPreview, download, startBtn } = elements();
	resultPreview.pause();
	resultPreview.removeAttribute('src');
	resultPreview.load();
	const state = getRecorderState();
	if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
	releaseMedia();
	hideResult();
	setStatus(t('recordDiscarded'));
	menu.classList.remove('show');
}

function handleAcceptResultDownload() {
	acceptResultDownload();
}

// Recording finish handler (called from core when recorder stops)
function onRecordingFinish(result) {
	if (result.discarded) {
		stopTimer();
		setRecordingUi(false);
		const { pauseBtn, buttons, menuTimer } = elements();
		if (pauseBtn) {
			pauseBtn.textContent = t('recordPause');
			pauseBtn.classList.remove('resume');
		}
		buttons?.forEach(button => {
			button.classList.remove('paused');
			const time = button.querySelector('.record-time');
			if (time) time.textContent = '';
		});
		if (menuTimer) menuTimer.textContent = '';
		setStatus(t('recordDiscarded'));
		menu.classList.remove('show');
		requestAnimationFrame(applyFacePosition);
		return;
	}
	
	stopTimer();
	setRecordingUi(false);
	const { pauseBtn, buttons, menuTimer, stopBtn, discardBtn, startBtn } = elements();
	if (pauseBtn) {
		pauseBtn.textContent = t('recordPause');
		pauseBtn.classList.remove('resume');
	}
	buttons?.forEach(button => {
		button.classList.remove('paused');
		const time = button.querySelector('.record-time');
		if (time) time.textContent = '';
	});
	if (menuTimer) menuTimer.textContent = '';
	
	showResult(result.blob, result.url, result.mimeType);
	if (stopBtn) stopBtn.disabled = false;
	if (discardBtn) discardBtn.disabled = false;
	if (startBtn) startBtn.hidden = true;
	setStatus(t('recordReady'));
	menu.classList.add('show');
	requestAnimationFrame(applyFacePosition);
}



// We need to hook into the core's finishRecording
// For now, we'll use a different approach - the core module will call a callback

export function initRecording() {
	menu = document.getElementById('recordingMenu');
	const outputCanvas = document.getElementById('recordingOutputCanvas');
	const facePreview = document.getElementById('recordingFacePreview');
	
	// Initialize sub-modules
	initCompositor(outputCanvas);
	initFace(facePreview);
	
	// Setup global listeners
	setupGlobalListeners(
		handleTogglePause,
		handleStopRecording,
		handleDiscardRecording,
		handleDiscardResult,
		handleAcceptResultDownload
	);
	
	// Start button
	const { startBtn } = elements();
	startBtn?.addEventListener('click', handleStartRecording);
	
	// Close menu on outside click
	document.addEventListener('click', event => {
		if (menu && !menu.contains(event.target) && !event.target.closest('.record-toolbar-btn') && menu.classList.contains('show')) {
			menu.classList.remove('show');
			requestAnimationFrame(applyFacePosition);
			if (!getRecorderState().recorder) {
				import('../property-panel.js').then(m => m.updatePropertyPanel());
			}
		}
	});
}

export function isRecording() {
	return !!getRecorderState().recorder && getRecorderState().recorder.state !== 'inactive';
}

// Re-export sub-module functions for backward compatibility
export { drawFace } from './recording-face.js';
export { startComposition, stopComposition, getOutputCanvas, getOutputCanvas as getOutputCtx } from './recording-compositor.js';
