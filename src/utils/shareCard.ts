import { STORE_CONFIG } from '../config/catalog';

export async function generateAndShareDesignCard(opts: {
  screenshotDataUrl: string;
  productName: string;
  sizeTier: string;
  baseColor: string;
  accentColor: string;
  price: number;
}): Promise<void> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Brand header
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(STORE_CONFIG.brandName.toUpperCase(), W / 2, 150);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '32px sans-serif';
  ctx.fillText('CUSTOM 3D-PRINTED DESIGN PREVIEW', W / 2, 210);

  // 3D Screenshot frame
  if (opts.screenshotDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const boxW = 920;
        const boxH = 920;
        const bx = (W - boxW) / 2;
        const by = 290;

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(bx - 12, by - 12, boxW + 24, boxH + 24, 40);
        ctx.fill();

        const scale = Math.min(boxW / img.width, boxH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, bx + (boxW - dw) / 2, by + (boxH - dh) / 2, dw, dh);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = opts.screenshotDataUrl;
    });
  }

  // Details
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(opts.productName, W / 2, 1340);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '36px sans-serif';
  ctx.fillText(
    `Size ${opts.sizeTier}  •  ${opts.baseColor} / ${opts.accentColor}`,
    W / 2,
    1420
  );

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(`₹${opts.price}`, W / 2, 1540);

  // Footer watermark
  ctx.fillStyle = '#64748b';
  ctx.font = '30px sans-serif';
  ctx.fillText(`Customize yours at ${window.location.origin}`, W / 2, 1780);

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) return;

  const file = new File([blob], 'PrintCraft3D_DesignCard.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `My Custom ${opts.productName}`,
        files: [file],
      });
      return;
    } catch {
      // Fall back to direct download if user cancels share sheet
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'PrintCraft3D_DesignCard.png';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
