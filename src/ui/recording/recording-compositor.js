// OpenMathBoard — Frame composition for recording
// PR-110: Split from recording.js
import { getCanvas, getCanvasRect, getCamera, getCurrentStroke, getDomRefs } from '../../core/state.js';
import { drawStroke } from '../../canvas/renderer.js';
import { drawFace } from './recording-face.js';

let outputCanvas = null;
let outputCtx = null;
let compositorFrame = null;

function drawImportedImages(scaleX, scaleY) {
	const refs = getDomRefs();
	if (!refs.imagesLayer) return;
	for (const wrapper of refs.imagesLayer.querySelectorAll('.imported-image')) {
		const image = wrapper.querySelector('img');
		if (!image?.complete) continue;
		outputCtx.drawImage(
			image, wrapper.offsetLeft * scaleX, wrapper.offsetTop * scaleY,
			wrapper.offsetWidth * scaleX, image.offsetHeight * scaleY
		);
	}
}

function compositeFrame() {
	const rect = getCanvasRect();
	const scene = getCanvas();
	if (!rect || !scene) return;
	const scaleX = outputCanvas.width / rect.width;
	const scaleY = outputCanvas.height / rect.height;
	outputCtx.fillStyle = '#ffffff';
	outputCtx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
	drawImportedImages(scaleX, scaleY);
	outputCtx.drawImage(scene, 0, 0, outputCanvas.width, outputCanvas.height);

	const currentStroke = getCurrentStroke();
	if (currentStroke) {
		const camera = getCamera();
		outputCtx.save();
		outputCtx.scale(scaleX, scaleY);
		outputCtx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
		outputCtx.scale(camera.zoom, camera.zoom);
		drawStroke(outputCtx, currentStroke, camera);
		outputCtx.restore();
	}
	drawFace(outputCtx, outputCanvas);
	compositorFrame = requestAnimationFrame(compositeFrame);
}

function configureOutputCanvas() {
	const rect = getCanvasRect();
	const maxDimension = 1280;
	const scale = Math.min(1, maxDimension / Math.max(rect.width, rect.height));
	outputCanvas.width = Math.max(2, Math.round(rect.width * scale / 2) * 2);
	outputCanvas.height = Math.max(2, Math.round(rect.height * scale / 2) * 2);
}

export function initCompositor(canvasElement) {
	outputCanvas = canvasElement;
	outputCtx = outputCanvas.getContext('2d');
}

export function startComposition() {
	configureOutputCanvas();
	compositeFrame();
}

export function stopComposition() {
	if (compositorFrame !== null) cancelAnimationFrame(compositorFrame);
	compositorFrame = null;
}

export function getOutputCanvas() {
	return outputCanvas;
}

export function getOutputCtx() {
	return outputCtx;
}
