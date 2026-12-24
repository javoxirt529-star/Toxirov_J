// =====================================================================
// PUSHUP LEGENDS — Electron Main Process (Windows .exe & macOS .dmg)
// Serves bundled dist/ strictly over loopback 127.0.0.1 so ES modules,
// MediaPipe WASM pose tracking, webcam WebRTC, and Supabase work cleanly.
// =====================================================================

const { app, BrowserWindow, session, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

let server = null;
let appOrigin = null;

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function startStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const resolvedBase = path.resolve(distDir);
    const srv = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      let rawPath = '/';
      try {
        rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      const rel = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
      let filePath = path.resolve(resolvedBase, rel);

      // Strict path confinement inside dist/
      if (!filePath.startsWith(resolvedBase + path.sep) && filePath !== path.join(resolvedBase, 'index.html')) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const existsAsFile =
        fs.existsSync(filePath) && fs.statSync(filePath).isFile();

      if (!existsAsFile) {
        const ext = path.extname(filePath);
        if (!ext || ext === '.html') {
          filePath = path.join(resolvedBase, 'index.html');
        } else {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });

    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createWindow() {
  const distDir = path.join(__dirname, '..', 'dist');
  const started = await startStaticServer(distDir);
  server = started.server;
  appOrigin = started.origin;

  // Grant camera/media permissions strictly to our bundled loopback origin
  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (permission === 'media' && requestingOrigin.startsWith(appOrigin)) return true;
    return false;
  });

  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    const url = wc?.getURL?.() || '';
    if (permission === 'media' && url.startsWith(appOrigin)) {
      callback(true);
      return;
    }
    callback(false);
  });

  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#09090B',
    title: 'Pushup Legends',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  // Open external links safely in the OS default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(appOrigin)) {
      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        shell.openExternal(targetUrl);
      }
    }
  });

  await win.loadURL(appOrigin);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (server) {
    try {
      server.close();
    } catch {
      // ignore
    }
    server = null;
  }
});
