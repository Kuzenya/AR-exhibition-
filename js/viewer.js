/**
 * viewer.js — создание <model-viewer> для 3D/AR и генерация QR-кодов.
 * QR-функции умеют отрисовку на canvas и сборку PNG для печати.
 */

/** Создаёт настроенный элемент <model-viewer>. */
export function createViewer({ src, alt, interactive = false, autoRotate = false }) {
  const mv = document.createElement('model-viewer');
  mv.setAttribute('src', src);
  mv.setAttribute('alt', alt);
  mv.setAttribute('loading', interactive ? 'eager' : 'lazy');
  mv.setAttribute('shadow-intensity', '1');
  mv.setAttribute('shadow-softness', '0.8');
  mv.setAttribute('exposure', '1.05');
  if (autoRotate) {
    mv.setAttribute('auto-rotate', '');
    mv.setAttribute('rotation-per-second', '18deg');
    mv.setAttribute('interaction-prompt', 'none');
  }
  if (interactive) {
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('touch-action', 'pan-y');
    mv.setAttribute('ar', '');
    // WebXR и Scene Viewer — Android; Quick Look подключается,
    // когда у модели появится USDZ-версия (см. README).
    mv.setAttribute('ar-modes', 'webxr scene-viewer quick-look');
    mv.setAttribute('ar-scale', 'fixed');
    mv.setAttribute('min-camera-orbit', 'auto auto 0.5m');
    mv.setAttribute('camera-orbit', '-30deg 75deg auto');
  }
  return mv;
}

/** Строит QR-матрицу через vendor/qrcode.js. */
function makeQr(url) {
  if (!window.qrcode) throw new Error('qrcode.js не загружен');
  const qr = window.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return qr;
}

/** Рисует QR-код на canvas нужного размера (px — сторона картинки). */
export function drawQr(canvas, url, px = 592) {
  const qr = makeQr(url);
  const modules = qr.getModuleCount();
  const margin = 2; // тихая зона в модулях
  const total = modules + margin * 2;
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#231503';
  const cell = px / total;
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row, col)) {
        ctx.fillRect(
          Math.floor((col + margin) * cell),
          Math.floor((row + margin) * cell),
          Math.ceil(cell),
          Math.ceil(cell),
        );
      }
    }
  }
  return canvas;
}

/**
 * Собирает печатный PNG: QR-код + подпись (название, автор).
 * Возвращает Promise<Blob>.
 */
export async function buildQrPoster(url, { title, author }) {
  await document.fonts.ready.catch(() => {});
  const W = 1240;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // фон и рамка
  ctx.fillStyle = '#f8f4ee';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#231503';
  ctx.lineWidth = 3;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // QR
  const qrSize = 860;
  const qrCanvas = drawQr(document.createElement('canvas'), url, qrSize);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect((W - qrSize) / 2 - 20, 120 - 20, qrSize + 40, qrSize + 40);
  ctx.drawImage(qrCanvas, (W - qrSize) / 2, 120);

  // подписи
  ctx.fillStyle = '#231503';
  ctx.textAlign = 'center';
  ctx.font = '300 64px "Playfair Display", Georgia, serif';
  ctx.fillText(`«${title}»`, W / 2, 1105, W - 160);
  ctx.font = '500 30px "IBM Plex Mono", monospace';
  ctx.fillText(author.toUpperCase(), W / 2, 1165, W - 160);

  ctx.fillStyle = '#a39b90';
  ctx.font = '400 26px Manrope, sans-serif';
  ctx.fillText('Наведите камеру смартфона,', W / 2, 1265);
  ctx.fillText('чтобы открыть скульптуру в дополненной реальности', W / 2, 1305);

  ctx.fillStyle = '#b04a30';
  ctx.font = '500 24px "IBM Plex Mono", monospace';
  ctx.fillText('ПЛАСТИКА · AR-ВЫСТАВКА', W / 2, 1400);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** Скачивает PNG QR-кода через временную ссылку. */
export async function downloadQrPng(url, meta, slug) {
  const blob = await buildQrPoster(url, meta);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `qr-${slug}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
