const { app, BrowserWindow, ipcMain, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

// Register a permanent secure local scheme so localStorage persists across restarts
// and all assets work 100% offline with zero network ports or firewall prompts.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const gotTheLock = app.requestSingleInstanceLock();
let mainWindow = null;

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getDistDir() {
  const appDist = path.join(__dirname, 'app-dist');
  if (fs.existsSync(path.join(appDist, 'index.html'))) {
    return appDist;
  }
  return path.join(__dirname, 'dist');
}

function registerAppProtocol() {
  const distDir = getDistDir();

  protocol.handle('app', (request) => {
    const reqUrl = new URL(request.url);
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === '/' || pathname === '') {
      pathname = '/index.html';
    }

    const safeRelative = pathname.replace(/^\/+/, '');
    const candidatePath = path.resolve(distDir, safeRelative);

    // Ensure resolved path stays strictly inside distDir
    if (
      candidatePath.startsWith(distDir + path.sep) &&
      fs.existsSync(candidatePath) &&
      fs.statSync(candidatePath).isFile()
    ) {
      return net.fetch(pathToFileURL(candidatePath).toString());
    }

    return net.fetch(pathToFileURL(path.join(distDir, 'index.html')).toString());
  });
}

function getAutomaticBackupDir() {
  return path.join(app.getPath('userData'), 'backups');
}

function isTrustedAppEvent(event) {
  return Boolean(event.senderFrame && event.senderFrame.url.startsWith('app://bunn-esketo/'));
}

function validateBackupJson(json) {
  if (typeof json !== 'string' || Buffer.byteLength(json, 'utf8') > 250 * 1024 * 1024) return false;
  try {
    const parsed = JSON.parse(json);
    return Boolean(parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.products) && parsed.settings);
  } catch {
    return false;
  }
}

function registerBackupIpc() {
  ipcMain.handle('pos:backup-save', async (event, json) => {
    if (!isTrustedAppEvent(event)) return { ok: false, error: 'Unauthorized request' };
    if (!validateBackupJson(json)) return { ok: false, error: 'Invalid backup data' };
    try {
      const dir = getAutomaticBackupDir();
      await fs.promises.mkdir(dir, { recursive: true });
      const date = new Date();
      const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const fileName = `auto-${day}.json`;
      const target = path.join(dir, fileName);
      const temp = `${target}.tmp`;
      await fs.promises.writeFile(temp, json, 'utf8');
      await fs.promises.rename(temp, target);

      const files = (await fs.promises.readdir(dir))
        .filter((name) => /^auto-\d{4}-\d{2}-\d{2}\.json$/.test(name))
        .sort()
        .reverse();
      await Promise.all(files.slice(30).map((name) => fs.promises.unlink(path.join(dir, name)).catch(() => {})));
      return { ok: true, fileName };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  });

  ipcMain.handle('pos:backup-list', async (event) => {
    if (!isTrustedAppEvent(event)) return [];
    try {
      const dir = getAutomaticBackupDir();
      await fs.promises.mkdir(dir, { recursive: true });
      const names = (await fs.promises.readdir(dir)).filter((name) => /^auto-\d{4}-\d{2}-\d{2}\.json$/.test(name));
      const backups = await Promise.all(names.map(async (fileName) => {
        const stat = await fs.promises.stat(path.join(dir, fileName));
        return { fileName, modifiedAt: stat.mtime.toISOString(), sizeBytes: stat.size };
      }));
      return backups.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    } catch {
      return [];
    }
  });

  ipcMain.handle('pos:backup-read', async (event, fileName) => {
    if (!isTrustedAppEvent(event)) return { ok: false, error: 'Unauthorized request' };
    if (typeof fileName !== 'string' || !/^auto-\d{4}-\d{2}-\d{2}\.json$/.test(fileName)) {
      return { ok: false, error: 'Invalid backup name' };
    }
    try {
      const content = await fs.promises.readFile(path.join(getAutomaticBackupDir(), fileName), 'utf8');
      if (!validateBackupJson(content)) return { ok: false, error: 'Backup file is invalid' };
      return { ok: true, content };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  });

  ipcMain.handle('pos:backup-open-folder', async (event) => {
    if (!isTrustedAppEvent(event)) return { ok: false, error: 'Unauthorized request' };
    try {
      const dir = getAutomaticBackupDir();
      await fs.promises.mkdir(dir, { recursive: true });
      const error = await shell.openPath(dir);
      return error ? { ok: false, error } : { ok: true };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  });
}

function registerPrintIpc() {
  ipcMain.handle('pos:get-printers', async (event) => {
    try {
      const list = await event.sender.getPrintersAsync();
      return list.map((p) => ({
        name: p.name,
        displayName: p.displayName || p.name,
        isDefault: Boolean(p.isDefault),
      }));
    } catch {
      return [];
    }
  });

  // Fallback HTML print (used for A4 period reports)
  ipcMain.handle('pos:print', async (event, options = {}) => {
    const silent = options.silent !== false;
    const deviceName = typeof options.deviceName === 'string' ? options.deviceName : '';
    const copies = Math.max(1, Math.min(3, Number(options.copies) || 1));

    return new Promise((resolve) => {
      try {
        event.sender.print(
          {
            silent,
            printBackground: true,
            deviceName,
            copies,
            margins: {
              marginType: 'none',
            },
          },
          (success, failureReason) => {
            resolve(success ? { ok: true } : { ok: false, error: failureReason || 'Print failed' });
          }
        );
      } catch (err) {
        resolve({ ok: false, error: String(err) });
      }
    });
  });

  // Dedicated offscreen pure-image thermal print window (100% immune to Arabic '????')
  ipcMain.handle('pos:print-image', async (_event, options = {}) => {
    const dataUrl = typeof options.dataUrl === 'string' ? options.dataUrl : '';
    if (!dataUrl.startsWith('data:image/')) {
      return { ok: false, error: 'Invalid receipt image' };
    }

    const widthMm = Math.max(48, Math.min(90, Number(options.widthMm) || 74));
    const heightMm = Math.max(40, Math.min(600, Number(options.heightMm) || 140));
    const silent = options.silent !== false;
    const deviceName = typeof options.deviceName === 'string' ? options.deviceName : '';
    const copies = Math.max(1, Math.min(3, Number(options.copies) || 1));

    let printWin = null;
    try {
      printWin = new BrowserWindow({
        show: false,
        width: Math.round(widthMm * 4),
        height: Math.round(heightMm * 4),
        backgroundColor: '#FFFFFF',
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${widthMm}mm; background: #ffffff; margin: 0; padding: 0; }
  img { display: block; width: ${widthMm}mm; height: auto; }
</style>
</head>
<body><img id="receipt-img" src="${dataUrl}" /></body>
</html>`;

      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

      // Guarantee image bitmap is fully decoded before spooling to thermal driver
      await printWin.webContents.executeJavaScript(`
        (async () => {
          const img = document.getElementById('receipt-img');
          if (img && !img.complete) {
            await new Promise((r) => { img.onload = r; img.onerror = r; });
          }
          if (img && typeof img.decode === 'function') {
            await img.decode().catch(() => {});
          }
        })();
      `);

      const result = await new Promise((resolve) => {
        printWin.webContents.print(
          {
            silent,
            printBackground: true,
            deviceName,
            copies,
            margins: { marginType: 'none' },
            pageSize: {
              width: Math.round(widthMm * 1000),
              height: Math.round(heightMm * 1000),
            },
          },
          (success, failureReason) => {
            resolve(success ? { ok: true } : { ok: false, error: failureReason || 'Print failed' });
          }
        );
      });

      return result;
    } catch (err) {
      return { ok: false, error: String(err) };
    } finally {
      if (printWin && !printWin.isDestroyed()) {
        printWin.close();
      }
    }
  });
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'بن اسكتو - نظام الكاشير والمطحنة',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    backgroundColor: '#F7F7F5',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>خطأ</title></head><body style="font-family:Tahoma,Arial,sans-serif;padding:32px;background:#f7f7f5;color:#1c1917"><h2>تعذر تحميل واجهة البرنامج</h2><p>الكود: ${errorCode} — ${errorDescription}</p><p dir="ltr">${validatedURL}</p></body></html>`;
    mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    mainWindow.show();
  });

  mainWindow.loadURL('app://bunn-esketo/');
}

app.whenReady().then(() => {
  registerAppProtocol();
  registerPrintIpc();
  registerBackupIpc();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
