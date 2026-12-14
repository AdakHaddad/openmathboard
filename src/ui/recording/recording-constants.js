// OpenMathBoard — Recording constants
// PR-110: Split from recording.js

export const MIME_CANDIDATES_WITH_AUDIO = [
	'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
	'video/mp4',
	'video/webm;codecs=vp8,opus',
	'video/webm'
];

export const MIME_CANDIDATES_VIDEO_ONLY = [
	'video/mp4;codecs=avc1.42E01E',
	'video/mp4',
	'video/webm;codecs=vp8',
	'video/webm'
];

export const FACE_SIZES = { small: 0.18, medium: 0.25, large: 0.32 };
export const FACE_CORNERS = {
	'top-left': { x: 0, y: 0 }, 'top-right': { x: 1, y: 0 },
	'bottom-left': { x: 0, y: 1 }, 'bottom-right': { x: 1, y: 1 }
};
