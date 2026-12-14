'use strict';

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, Menu, dialog, shell } = require('electron');

/**
 * Verdant Rift v6.4 — Electron Desktop Main Process (`electron/main.cjs`).
 *
 * Responsibilities:
 *  - Configures hardware-accelerated WebGL2 / Windows ANGLE (D3D11) flags and
 *    smooth 60 FPS presentation before Chromium initializes the GPU process.
 *  - Enforces single-instance locking so double-clicking the desktop shortcut
 *    focuses the running sanctuary instead of spawning duplicate GPU contexts.
 *  - Wires `electron/preload.cjs` with strict context isolation (`contextIsolation: true`,
 *    `nodeIntegration: false`, `sandbox: true`).
 *  - Handles `verdant-rift:quit` and `verdant-rift:toggle-fullscreen` IPC events
 *    from `SanctuaryPolishController.quitGame()` for clean native Windows shutdown
 *    with zero lingering background processes.
 */

const IPC_CHANNELS = Object.freeze({
  QUIT: 'verdant-rift:quit',
  TOGGLE_FULLSCREEN: 'verdant-rift:toggle-fullscreen',
});

const APP_TITLE = 'VERDANT RIFT';
const DARK_SANCTUARY_BG = '#040a07';

let mainWindow = null;
let isQuitting = false;

// =============================================================================
// GPU & AUDIO COMMAND-LINE FLAGS (Must execute before app.whenReady())
// =============================================================================
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-webgl2-compute-context');
if (process.platform === 'win32') {
  // Prefer hardware ANGLE D3D11 backend matching Verdant Rift's NaN-safe HDR shaders
  app.commandLine.appendSwitch('use-angle', 'd3d11');
}

// =============================================================================
// SINGLE-INSTANCE LOCK
// =============================================================================
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

function resolveWindowIcon() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.png'),
  ];
  for (let i = 0; i < candidates.length; i++) {
    if (fs.existsSync(candidates[i])) return candidates[i];
  }
  return undefined;
}

function createMainWindow() {
  const iconPath = resolveWindowIcon();
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL) || process.argv.includes('--dev');

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    title: APP_TITLE,
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: DARK_SANCTUARY_BG,
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  // Prevent popups or untrusted external navigation inside the game window
  // Only the support link may leave the game, and it opens in the player's own browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(www\.)?buymeacoffee\.com\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Clean reveal only once the dark sanctuary frame is ready (zero white flash)
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    mainWindow.focus();
  });

  // Native desktop keyboard shortcuts (F11 / Alt+Enter fullscreen; leaves F3 free for Profiler)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !mainWindow || mainWindow.isDestroyed()) return;

    const isF11 = input.key === 'F11';
    const isAltEnter = input.key === 'Enter' && input.alt && !input.control && !input.meta;
    if (isF11 || isAltEnter) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return;
    }

    if (input.key === 'F12' && (isDev || input.shift)) {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Load Vite dev server if specified, otherwise load the production Vite bundle
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
    return;
  }

  const distIndexPath = path.join(__dirname, '..', 'dist', 'index.html');
  if (fs.existsSync(distIndexPath)) {
    mainWindow.loadFile(distIndexPath);
  } else {
    dialog.showErrorBox(
      APP_TITLE,
      'Production build not found (dist/index.html). Run "npm run build" before launching the desktop app.'
    );
    app.quit();
  }
}

// =============================================================================
// NATIVE IPC HANDLERS (Consumed via window.electronAPI in electron/preload.cjs)
// =============================================================================
ipcMain.on(IPC_CHANNELS.QUIT, () => {
  if (isQuitting) return;
  isQuitting = true;

  if (mainWindow && !mainWindow.isDestroyed()) {
    // Allow renderer beforeunload to complete cleanly, then destroy & exit
    mainWindow.close();
  }
  app.quit();
});

ipcMain.on(IPC_CHANNELS.TOGGLE_FULLSCREEN, () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
});

// =============================================================================
// APPLICATION LIFECYCLE
// =============================================================================
app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && !isQuitting) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  app.quit();
});