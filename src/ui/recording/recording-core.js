// OpenMathBoard — Core recording logic (MediaRecorder handling)
// PR-110: Split from recording.js
import { MIME_CANDIDATES_WITH_AUDIO, MIME_CANDIDATES_VIDEO_ONLY } from './recording-constants.js';
import { trackEvent } from '../../core/telemetry.js';
import { t } from '../../i18n/i18n.js';
import { initCompositor, startComposition, stopComposition, getOutputCanvas } from './recording-compositor.js';
import { releaseFaceMedia, getFaceState, applyPosition as applyFacePosition } from './recording-face.js';

let recorder = null;
let mediaStream = null;
let recordingStream = null;
let chunks = [];
let timerId = null;
let startedAt = 0;
let pausedAt = null;
let totalPausedMs = 0;
let discardRequested = false;
let resultUrl = null;

// Status helper (will be overridden by main module)
let setStatus = (msg, err) => console.log(msg, err);
export function setSetStatus(fn) { setStatus = fn; }

function chooseRecorder(stream) {
	const candidates = stream.getAudioTracks().length
		? MIME_CANDIDATES_WITH_AUDIO
		: MIME_CANDIDATES_VIDEO_ONLY;
	for (const mimeType of candidates) {
		if (!MediaRecorder.isTypeSupported(mimeType)) continue;
		try {
			return new MediaRecorder(stream, {
				mimeType, videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 96_000
			});
		} catch { /* Try the next Safari-supported format. */ }
	}
	return new MediaRecorder(stream);
}

async function requestMedia(micEnabled, faceEnabled) {
	const tracks = [];
	const failures = [];
	
	if (faceEnabled) {
		try {
			const { startCameraPreview } = await import('./recording-face.js');
			const camera = await startCameraPreview();
			tracks.push(...camera.getVideoTracks());
		} catch {
			failures.push(t('recordCameraUnavailable'));
		}
	}
	if (micEnabled) {
		try {
			const getUserMedia = window.__OMB_GET_USER_MEDIA || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
			const mic = await getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false
			});
			tracks.push(...mic.getAudioTracks());
		} catch {
			failures.push(t('recordMicUnavailable'));
		}
	}
	if (tracks.length === 0 && failures.length > 0) throw new Error(failures.join(' '));
	return { stream: new MediaStream(tracks), warning: failures.join(' ') };
}

export async function startRecording(micEnabled, faceEnabled) {
	if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia ||
		typeof MediaRecorder === 'undefined' || typeof getOutputCanvas().captureStream !== 'function') {
		setStatus(t('recordHttpsRequired'), true);
		return false;
	}
	
	try {
		const media = await requestMedia(micEnabled, faceEnabled);
		mediaStream = media.stream;
		if (faceEnabled) applyFacePosition();
		startComposition();
		const canvasStream = getOutputCanvas().captureStream(30);
		recordingStream = new MediaStream([...canvasStream.getVideoTracks(), ...mediaStream.getAudioTracks()]);
		recorder = chooseRecorder(recordingStream);
		chunks = [];
		recorder.addEventListener('dataavailable', event => { if (event.data?.size) chunks.push(event.data); });
		recorder.addEventListener('stop', finishRecording, { once: true });
		recorder.addEventListener('error', event => failRecording(event.error || new Error('MediaRecorder error')), { once: true });
		recorder.start(1000);
		startedAt = Date.now();
		pausedAt = null;
		totalPausedMs = 0;
		discardRequested = false;
		setStatus(media.warning || t('recordRecording'));
		return true;
	} catch (error) {
		failRecording(error);
		return false;
	}
}

export function togglePause() {
	if (!recorder) return;
	if (recorder.state === 'recording') {
		recorder.pause();
		pausedAt = Date.now();
		clearInterval(timerId); timerId = null;
	} else if (recorder.state === 'paused') {
		recorder.resume();
		totalPausedMs += Date.now() - pausedAt;
		pausedAt = null;
	}
}

export function stopRecording() {
	if (!recorder || recorder.state === 'inactive') return;
	recorder.stop();
}

export function discardRecording() {
	if (!recorder) return;
	discardRequested = true;
	recorder.stop();
}

function releaseMedia() {
	stopComposition();
	clearInterval(timerId); timerId = null;
	recordingStream?.getTracks().forEach(track => track.stop());
	mediaStream?.getTracks().forEach(track => track.stop());
	recordingStream = null;
	mediaStream = null;
	releaseFaceMedia();
}

function failRecording(error) {
	trackEvent('recording_failed', { errorType: error?.name || 'Error' }, 'error');
	releaseMedia();
	setStatus(`${t('recordFailed')}: ${error?.message || error}`, true);
	recorder = null;
}

function finishRecording() {
	const { resultUrl: oldUrl } = getState();
	if (discardRequested) {
		releaseMedia();
		if (oldUrl) URL.revokeObjectURL(oldUrl);
		setState({ recorder: null, chunks: [], discardRequested: false, resultUrl: null });
		return { discarded: true };
	}
	const type = recorder?.mimeType || chunks[0]?.type || 'video/webm';
	const blob = new Blob(chunks, { type });
	releaseMedia();
	if (oldUrl) URL.revokeObjectURL(oldUrl);
	const newUrl = URL.createObjectURL(blob);
	setState({ resultUrl: newUrl, recorder: null, chunks: [] });
	return { discarded: false, blob, url: newUrl, mimeType: type };
}

function getState() {
	return { recorder, mediaStream, recordingStream, chunks, timerId, startedAt, pausedAt, totalPausedMs, discardRequested, resultUrl };
}

function setState(obj) {
	if (obj.recorder !== undefined) recorder = obj.recorder;
	if (obj.mediaStream !== undefined) mediaStream = obj.mediaStream;
	if (obj.recordingStream !== undefined) recordingStream = obj.recordingStream;
	if (obj.chunks !== undefined) chunks = obj.chunks;
	if (obj.timerId !== undefined) timerId = obj.timerId;
	if (obj.startedAt !== undefined) startedAt = obj.startedAt;
	if (obj.pausedAt !== undefined) pausedAt = obj.pausedAt;
	if (obj.totalPausedMs !== undefined) totalPausedMs = obj.totalPausedMs;
	if (obj.discardRequested !== undefined) discardRequested = obj.discardRequested;
	if (obj.resultUrl !== undefined) resultUrl = obj.resultUrl;
}

export function getRecorderState() {
	return {
		recorder,
		state: recorder?.state || 'inactive',
		startedAt,
		pausedAt,
		totalPausedMs,
		discardRequested,
		resultUrl,
		hasMediaStream: !!mediaStream
	};
}

export function setTimerId(id) { timerId = id; }
export function getTimerId() { return timerId; }
export function clearTimer() { clearInterval(timerId); timerId = null; }

export { releaseMedia };
