'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Verdant Rift v6.4 — Secure Electron Preload Bridge (`electron/preload.cjs`).
 *
 * Exposes a minimal, context-isolated API (`window.electronAPI`) to the renderer
 * without enabling `nodeIntegration`. Consumed by `SanctuaryPolishController.quitGame()`
 * so clicking `Quit Game` in the packaged Windows `.exe` triggers a clean native exit.
 */
const ALLOWED_SEND_CHANNELS = Object.freeze({
  QUIT: 'verdant-rift:quit',
  TOGGLE_FULLSCREEN: 'verdant-rift:toggle-fullscreen',
});

contextBridge.exposeInMainWorld('electronAPI', Object.freeze({
  isDesktop: true,
  platform: process.platform,

  /**
   * Requests a clean native Electron application shutdown after renderer audio
   * fade-out and `SaveSystem` flush have completed.
   */
  quit() {
    ipcRenderer.send(ALLOWED_SEND_CHANNELS.QUIT);
  },

  /**
   * Optional helper allowing the renderer to toggle native borderless fullscreen.
   */
  toggleFullscreen() {
    ipcRenderer.send(ALLOWED_SEND_CHANNELS.TOGGLE_FULLSCREEN);
  },
}));