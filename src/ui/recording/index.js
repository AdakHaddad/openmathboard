// OpenMathBoard — Recording Module Index
// PR-110: Re-exports from sub-modules
export { initRecording, isRecording, drawFace } from './recording.js';
export { initFace, drawFace as drawFaceCore, releaseFaceMedia, getFaceState, applyPosition } from './recording-face.js';
export { initCompositor, startComposition, stopComposition, getOutputCanvas } from './recording-compositor.js';
export { startRecording, togglePause, stopRecording, discardRecording, getRecorderState, releaseMedia } from './recording-core.js';
export { setRecordingUi, updateTimer, setPausedUI, setStoppingUI, setDiscardingUI, showResult, hideResult, acceptResultDownload, toggleMenu, setupGlobalListeners, startTimer, stopTimer } from './recording-ui.js';
export { MIME_CANDIDATES_WITH_AUDIO, MIME_CANDIDATES_VIDEO_ONLY, FACE_SIZES, FACE_CORNERS } from './recording-constants.js';
