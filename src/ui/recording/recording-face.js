// OpenMathBoard — Face camera handling
// PR-110: Split from recording.js
import { getDomRefs } from '../../core/state.js';
import { FACE_SIZES, FACE_CORNERS } from './recording-constants.js';
import { trackEvent } from '../../core/telemetry.js';
import { t } from '../../i18n/i18n.js';
import { makeBottomSheetDismissible } from '../bottom-sheet.js';

let facePreview = null;
let cameraPreviewStream = null;
let cameraRequest = null;
let facePosition = { ...FACE_CORNERS['bottom-right'] };
let faceCorner = 'bottom-right';
let faceSize = 'medium';
let faceAspect = matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape';
let faceAspectManual = false;
let draggingFace = false;
let faceDragOffset = { x: 0, y: 0 };

function getElements() {
	const menu = document.getElementById('recordingMenu');
	if (!menu) return null;
	return {
		faceToggle: menu.querySelector('#recordFaceToggle'),
		faceSettings: menu.querySelector('#recordFaceSettings'),
		livePreviewToggle: menu.querySelector('#recordLivePreviewToggle'),
		facePreview
	};
}

function updateFaceSettings() {
	const { faceToggle, faceSettings, livePreviewToggle } = getElements();
	if (!faceToggle) return;
	
	faceSettings.hidden = !faceToggle.checked;
	facePreview.style.width = `${FACE_SIZES[faceSize] * 100}%`;
	
	const recordingMenu = document.getElementById('recordingMenu');
	if (recordingMenu) {
		recordingMenu.querySelectorAll('[data-corner]').forEach(btn => btn.classList.toggle('active', btn.dataset.corner === faceCorner));
		recordingMenu.querySelectorAll('[data-size]').forEach(btn => btn.classList.toggle('active', btn.dataset.size === faceSize));
		recordingMenu.querySelectorAll('[data-aspect]').forEach(btn => btn.classList.toggle('active', btn.dataset.aspect === faceAspect));
	}
	facePreview.classList.toggle('face-landscape', faceAspect === 'landscape');
	updateLivePreview();
	applyFacePreviewPosition();
}

function updateLivePreview() {
	const { livePreviewToggle } = getElements();
	if (!livePreviewToggle) return;
	const enabled = livePreviewToggle.checked;
	facePreview.classList.toggle('live-preview-off', !enabled);
}

async function startCameraPreview() {
	if (cameraPreviewStream?.getVideoTracks().some(track => track.readyState === 'live')) return cameraPreviewStream;
	if (cameraRequest) return cameraRequest;
	
	cameraRequest = (async () => {
		const getUserMedia = window.__OMB_GET_USER_MEDIA || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
		const portrait = faceAspect === 'portrait';
		const stream = await getUserMedia({
			audio: false,
			video: {
				facingMode: 'user',
				width: { ideal: portrait ? 480 : 640 },
				height: { ideal: portrait ? 640 : 480 },
				aspectRatio: { ideal: portrait ? 3 / 4 : 4 / 3 }
			}
		});
		if (!stream.getVideoTracks().length) throw new Error(t('recordCameraUnavailable'));
		cameraPreviewStream = stream;
		facePreview.srcObject = stream;
		facePreview.style.visibility = 'hidden';
		facePreview.hidden = false;
		updateLivePreview();
		applyFacePreviewPosition();
		await facePreview.play();
		applyFacePreviewPosition();
		await new Promise(resolve => requestAnimationFrame(resolve));
		facePreview.style.visibility = '';
		return stream;
	})();
	
	try {
		return await cameraRequest;
	} finally {
		cameraRequest = null;
	}
}

function stopCameraPreview() {
	cameraPreviewStream?.getTracks().forEach(track => track.stop());
	cameraPreviewStream = null;
	cameraRequest = null;
	facePreview.pause();
	facePreview.srcObject = null;
	facePreview.hidden = true;
	facePreview.style.visibility = '';
}

async function handleFaceToggle() {
	const { faceToggle } = getElements();
	if (!faceToggle) return;
	
	updateFaceSettings();
	if (!faceToggle.checked) {
		stopCameraPreview();
		return;
	}
	if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
		faceToggle.checked = false;
		updateFaceSettings();
		setStatus(t('recordHttpsRequired'), true);
		return;
	}
	setStatus(t('recordCameraRequesting'));
	try {
		await startCameraPreview();
		setStatus('');
	} catch (error) {
		faceToggle.checked = false;
		updateFaceSettings();
		stopCameraPreview();
		setStatus(`${t('recordCameraUnavailable')} ${error?.message || ''}`, true);
	}
}

function getFacePlacementBounds() {
	const container = getDomRefs().canvasContainer;
	const containerRect = container.getBoundingClientRect();
	const padding = 12;
	let usableHeight = container.clientHeight;
	const recordingMenu = document.getElementById('recordingMenu');
	if (recordingMenu?.classList.contains('show')) {
		const menuRect = recordingMenu.getBoundingClientRect();
		usableHeight = Math.min(usableHeight, menuRect.top - containerRect.top - 8);
	}
	return {
		container,
		containerRect,
		padding,
		maxLeft: Math.max(1, container.clientWidth - facePreview.offsetWidth - padding * 2),
		maxTop: Math.max(1, usableHeight - facePreview.offsetHeight - padding * 2)
	};
}

function applyFacePreviewPosition() {
	if (!facePreview || facePreview.hidden) return;
	const { padding, maxLeft, maxTop } = getFacePlacementBounds();
	facePreview.style.left = `${padding + facePosition.x * maxLeft}px`;
	facePreview.style.top = `${padding + facePosition.y * maxTop}px`;
}

function startFaceDrag(event) {
	if (facePreview.hidden) return;
	draggingFace = true;
	facePreview.setPointerCapture(event.pointerId);
	const rect = facePreview.getBoundingClientRect();
	faceDragOffset = { x: event.clientX - rect.left, y: event.clientY - rect.top };
	event.preventDefault();
}

function moveFaceDrag(event) {
	if (!draggingFace) return;
	const { containerRect, padding, maxLeft, maxTop } = getFacePlacementBounds();
	const left = Math.max(padding, Math.min(event.clientX - containerRect.left - faceDragOffset.x, padding + maxLeft));
	const top = Math.max(padding, Math.min(event.clientY - containerRect.top - faceDragOffset.y, padding + maxTop));
	facePosition = { x: (left - padding) / maxLeft, y: (top - padding) / maxTop };
	applyFacePreviewPosition();
	event.preventDefault();
}

function stopFaceDrag() {
	if (!draggingFace) return;
	draggingFace = false;
	facePosition = { x: facePosition.x < 0.5 ? 0 : 1, y: facePosition.y < 0.5 ? 0 : 1 };
	faceCorner = Object.keys(FACE_CORNERS).find(key => FACE_CORNERS[key].x === facePosition.x && FACE_CORNERS[key].y === facePosition.y);
	updateFaceSettings();
}

function drawFace(outputCtx, outputCanvas) {
	if (facePreview.hidden || facePreview.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
	const baseWidth = Math.round(outputCanvas.width * FACE_SIZES[faceSize]);
	const width = faceAspect === 'portrait' ? Math.round(baseWidth * 0.75) : baseWidth;
	const height = faceAspect === 'portrait' ? Math.round(width * 4 / 3) : Math.round(width * 3 / 4);
	const margin = Math.round(outputCanvas.width * 0.018);
	const x = margin + facePosition.x * (outputCanvas.width - width - margin * 2);
	const y = margin + facePosition.y * (outputCanvas.height - height - margin * 2);
	outputCtx.save();
	roundedRectPath(outputCtx, x, y, width, height, 22);
	outputCtx.clip();
	outputCtx.translate(x + width, y);
	outputCtx.scale(-1, 1);
	drawVideoCover(outputCtx, facePreview, width, height);
	outputCtx.restore();
	outputCtx.save();
	roundedRectPath(outputCtx, x, y, width, height, 22);
	outputCtx.strokeStyle = '#ffffff'; outputCtx.lineWidth = 5; outputCtx.stroke();
	outputCtx.restore();
}

// Shared drawing helpers
function roundedRectPath(ctx, x, y, width, height, radius) {
	const r = Math.min(radius, width / 2, height / 2);
	ctx.beginPath();
	ctx.moveTo(x + r, y); ctx.lineTo(x + width - r, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + r);
	ctx.lineTo(x + width, y + height - r);
	ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
	ctx.lineTo(x + r, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - r);
	ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
	ctx.closePath();
}

function drawVideoCover(ctx, video, width, height) {
	const sourceWidth = video.videoWidth, sourceHeight = video.videoHeight;
	if (!sourceWidth || !sourceHeight) return;
	const sourceRatio = sourceWidth / sourceHeight;
	const targetRatio = width / height;
	let sx = 0, sy = 0, sw = sourceWidth, sh = sourceHeight;
	if (sourceRatio > targetRatio) {
		sw = sourceHeight * targetRatio; sx = (sourceWidth - sw) / 2;
	} else {
		sh = sourceWidth / targetRatio; sy = (sourceHeight - sh) / 2;
	}
	ctx.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
}

// Status helper (will be overridden by main module)
let setStatus = (msg, err) => console.log(msg, err);
export function setSetStatus(fn) { setStatus = fn; }

export function initFace(previewElement) {
	facePreview = previewElement;
	
	// Make menu dismissible
	const recordingMenu = document.getElementById('recordingMenu');
	if (recordingMenu) {
		makeBottomSheetDismissible(recordingMenu, () => {
			recordingMenu.classList.remove('show');
			requestAnimationFrame(applyFacePreviewPosition);
		});
	}
	
	// Event listeners
	const { faceToggle, livePreviewToggle } = getElements();
	faceToggle?.addEventListener('change', handleFaceToggle);
	livePreviewToggle?.addEventListener('change', updateLivePreview);
	
	const menu = document.getElementById('recordingMenu');
	menu?.querySelectorAll('[data-corner]').forEach(button => button.addEventListener('click', () => {
		faceCorner = button.dataset.corner; facePosition = { ...FACE_CORNERS[faceCorner] }; updateFaceSettings();
	}));
	menu?.querySelectorAll('[data-size]').forEach(button => button.addEventListener('click', () => {
		faceSize = button.dataset.size; updateFaceSettings();
	}));
	menu?.querySelectorAll('[data-aspect]').forEach(button => button.addEventListener('click', () => {
		faceAspect = button.dataset.aspect;
		faceAspectManual = true;
		updateFaceSettings();
	}));
	
	facePreview.addEventListener('pointerdown', startFaceDrag);
	facePreview.addEventListener('pointermove', moveFaceDrag);
	facePreview.addEventListener('pointerup', stopFaceDrag);
	facePreview.addEventListener('pointercancel', stopFaceDrag);
	
	window.addEventListener('resize', () => {
		if (!faceAspectManual) {
			faceAspect = matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape';
			updateFaceSettings();
		} else applyFacePreviewPosition();
	});
	
	updateFaceSettings();
}

export function releaseFaceMedia() {
	stopCameraPreview();
}

export function getFaceState() {
	return {
		faceCorner,
		faceSize,
		faceAspect,
		facePosition,
		hasStream: !!cameraPreviewStream
	};
}

export function applyPosition() {
	applyFacePreviewPosition();
}

export { drawFace };
