import { RenderedReceiptImage } from './receiptCanvas';

export interface ThermalPrintOptions {
  silent: boolean;
  deviceName?: string;
  copies?: number;
}

/**
 * Prints a pure raster PNG receipt image either:
 * 1) Via Electron's dedicated offscreen thermal window (silent, exact mm page size, zero text nodes)
 * 2) Via a dedicated off-screen (non-display:none) iframe in Chrome/Edge/PWA so every image decodes
 *    before print and zero CSS/font/encoding issues can leak to the printer.
 */
export async function printThermalReceiptImage(
  rendered: RenderedReceiptImage,
  options: ThermalPrintOptions
): Promise<boolean> {
  if (!rendered.dataUrl) return false;
  const copies = Math.max(1, Math.min(2, options.copies || 1));

  // Path 1: Windows Desktop EXE (Electron silent direct image printing)
  if (window.bunnDesktop?.printReceiptImage) {
    const res = await window.bunnDesktop.printReceiptImage({
      dataUrl: rendered.dataUrl,
      widthMm: rendered.widthMm,
      heightMm: rendered.heightMm,
      silent: options.silent,
      deviceName: options.deviceName || '',
      copies,
    });
    if (res.ok) return true;
  }

  // Path 2: Browser / Chrome / Edge PWA — dedicated isolated image-only print iframe
  return printImageViaIsolatedIframe(rendered, copies);
}

function printImageViaIsolatedIframe(
  rendered: RenderedReceiptImage,
  copies: number
): Promise<boolean> {
  return new Promise((resolve) => {
    const existing = document.getElementById('bunn-thermal-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'bunn-thermal-print-frame';
    // Keep rendered offscreen (NOT display:none) so Chrome decodes PNG pixels immediately
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = `${rendered.widthMm}mm`;
    iframe.style.height = `${rendered.heightMm}mm`;
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      iframe.remove();
      resolve(false);
      return;
    }

    const copyBlocks = Array.from({ length: copies })
      .map(
        () =>
          `<div class="receipt-copy"><img src="${rendered.dataUrl}" alt="" /></div>`
      )
      .join('');

    doc.open();
    doc.write(`<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <title>فاتورة</title>
  <style>
    @page {
      size: ${rendered.widthMm}mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: ${rendered.widthMm}mm;
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .receipt-copy {
      width: ${rendered.widthMm}mm;
      page-break-after: always;
      break-after: page;
    }
    .receipt-copy:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    img {
      display: block;
      width: ${rendered.widthMm}mm;
      max-width: 100%;
      height: auto;
    }
  </style>
</head>
<body>${copyBlocks}</body>
</html>`);
    doc.close();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setTimeout(() => {
        iframe.remove();
      }, 400);
    };

    const runPrint = async () => {
      try {
        const imgs = Array.from(doc.querySelectorAll('img'));
        await Promise.all(
          imgs.map(async (img) => {
            if (!img.complete) {
              await new Promise<void>((r) => {
                img.onload = () => r();
                img.onerror = () => r();
              });
            }
            if (typeof img.decode === 'function') {
              await img.decode().catch(() => undefined);
            }
          })
        );

        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        setTimeout(cleanup, 60000);
        resolve(true);
      } catch {
        cleanup();
        resolve(false);
      }
    };

    setTimeout(() => {
      void runPrint();
    }, 60);
  });
}

export function downloadReceiptImagePng(dataUrl: string, filename: string): void {
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
