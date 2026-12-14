// OpenMathBoard — Export (copy to clipboard, save image)
// Uses centralized renderer (PR-104) for consistent output across canvas/export/recording
import { getCanvasRect, getDomRefs } from '../core/state.js';
import { getBoard, getCamera } from '../core/scene.js';
import { renderImageObjects } from './images.js';
import { drawObject } from '../canvas/renderer.js';
import { t } from '../i18n/i18n.js';
import { showToast } from './toast.js';

export async function copyToClipboard() {
	try {
		if (!window.isSecureContext) {
			showToast(t('toastCopyFailed'), 'error');
			return;
		}

		if (navigator.clipboard && window.ClipboardItem) {
			try {
				await navigator.clipboard.write([
					new ClipboardItem({ 'image/png': getCanvasBlob() })
				]);
				showToast(t('toastCopied'), 'success');
				return;
			} catch (clipboardErr) {
				console.error('Clipboard API failed:', clipboardErr.name, clipboardErr.message);
			}
		}

		const blob = await getCanvasBlob();

		if (navigator.canShare && navigator.share) {
			const file = new File([blob], 'openmathboard.png', { type: 'image/png' });
			if (navigator.canShare({ files: [file] })) {
				await navigator.share({ files: [file], title: 'OpenMathBoard' });
				showToast(t('toastShared') || 'Shared!', 'success');
				return;
			}
		}

		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'openmathboard-' + Date.now() + '.png';
		a.click();
		URL.revokeObjectURL(url);
		showToast(t('toastImageDownloaded'), 'success');
	} catch (err) {
		console.error('Copy failed:', err);
		showToast(t('toastCopyFailed'), 'error');
	}
}

export async function saveImage() {
	try {
		const blob = await getCanvasBlob();

		if ('showSaveFilePicker' in window) {
			const handle = await window.showSaveFilePicker({
				suggestedName: 'openmathboard-' + Date.now() + '.png',
				types: [{
					description: 'PNG Image',
					accept: { 'image/png': ['.png'] }
				}]
			});
			const writable = await handle.createWritable();
			await writable.write(blob);
			await writable.close();
			showToast(t('toastImageSaved'), 'success');
		} else {
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = 'openmathboard-' + Date.now() + '.png';
			a.click();
			URL.revokeObjectURL(url);
			showToast(t('toastImageDownloaded'), 'success');
		}
	} catch (err) {
		if (err.name !== 'AbortError') {
			console.error('Save failed:', err);
			showToast(t('toastSaveFailed'), 'error');
		}
	}
}

export async function getCanvasBlob() {
	const canvasRect = getCanvasRect();
	const refs = getDomRefs();
	const board = getBoard();
	const camera = getCamera();

	const tempCanvas = document.createElement('canvas');
	const dpr = window.devicePixelRatio || 1;
	tempCanvas.width = canvasRect.width * dpr;
	tempCanvas.height = canvasRect.height * dpr;
	const tempCtx = tempCanvas.getContext('2d');
	tempCtx.scale(dpr, dpr);

	// White background
	tempCtx.fillStyle = '#ffffff';
	tempCtx.fillRect(0, 0, canvasRect.width, canvasRect.height);

	// Apply camera transform - use centralized renderer logic
	tempCtx.save();
	tempCtx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
	tempCtx.scale(camera.zoom, camera.zoom);

	// Draw all scene objects using centralized renderer
	for (const obj of board.objects) {
		drawObject(tempCtx, obj, camera);
	}

	// Render images using centralized image renderer
	renderImageObjects(tempCtx, camera);

	tempCtx.restore();

	return new Promise(resolve => {
		tempCanvas.toBlob(resolve, 'image/png');
	});
}
