/**
 * Verdant Rift v6.4 — Commercial Menu Polish, Quit Confirmation & Resting Shutdown UI.
 *
 * Non-destructively augments the existing Main Menu and Pause Menu DOM without altering
 * existing Settings, Keybinds, Lore Codex, or Chapter Select wiring:
 *
 *  1. MAIN MENU ENHANCEMENTS:
 *     - Injects a gilded `JOURNEY COMPLETE` emblem unlocked once `storyFlags.heartwoodAwakened`
 *       is true on the player's persisted SaveSystem record.
 *     - Adds a subtle `Replay Intro` button and a bottom-aligned `Quit Game` button styled to
 *       match the sanctuary's gilded dark-emerald glass aesthetic.
 *
 *  2. PAUSE MENU ENHANCEMENTS:
 *     - Guarantees both `Return to Main Menu` and `Quit Game` are cleanly present.
 *     - Mid-session `Quit Game` opens a lightweight gilded-glass confirmation modal so players
 *       never exit accidentally mid-puzzle.
 *
 *  3. ATMOSPHERIC SHUTDOWN CURTAIN ("Sanctuary Resting"):
 *     - When running in a standard browser tab where `window.close()` is blocked, renders an
 *       atmospheric, zero-GPU-cost resting screen ("Sanctuary Resting — Progress Saved · You
 *       may safely close this tab") while GameEngine halts its `requestAnimationFrame` loop,
 *       with a single `Return to Sanctuary` button to wake cleanly back to the Main Menu.
 */

const MAIN_MENU_ROOT_SELECTORS = [
    '#main-menu',
    '#menu-screen',
    '#menu-overlay',
    '#title-screen',
    '[data-screen="menu"]',
    '.main-menu',
  ];
  
  const PAUSE_MENU_ROOT_SELECTORS = [
    '#pause-menu',
    '#pause-screen',
    '#pause-overlay',
    '[data-screen="pause"]',
    '.pause-menu',
  ];
  
  function findElementBySelectors(selectors) {
    for (let i = 0; i < selectors.length; i++) {
      const el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }
  
  function findButtonByText(root, patterns) {
    if (!root) return null;
    const buttons = root.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const txt = (buttons[i].textContent || '').trim().toLowerCase();
      for (let p = 0; p < patterns.length; p++) {
        if (txt.includes(patterns[p])) return buttons[i];
      }
    }
    return null;
  }
  
  export class SanctuaryPolishUI {
    /**
     * @param {object} [callbacks]
     * @param {() => void} [callbacks.onReplayIntro]
     * @param {() => void} [callbacks.onReturnToMenu]
     * @param {() => void} [callbacks.onConfirmQuit]
     * @param {() => void} [callbacks.onWakeFromRest]
     * @param {() => void} [callbacks.onUIClick]
     */
    constructor(callbacks = {}) {
      this.onReplayIntro = callbacks.onReplayIntro || null;
      this.onReturnToMenu = callbacks.onReturnToMenu || null;
      this.onConfirmQuit = callbacks.onConfirmQuit || null;
      this.onWakeFromRest = callbacks.onWakeFromRest || null;
      this.onUIClick = callbacks.onUIClick || null;
  
      this._modalOpen = false;
      this._restingOpen = false;
      this._journeyComplete = false;
  
      this._styleEl = null;
      this._injectedNodes = [];
      this._completionBadgeEl = null;
      this._replayIntroBtn = null;
      this._mainQuitBtn = null;
      this._pauseMenuBtn = null;
      this._pauseQuitBtn = null;
  
      this._modalEl = null;
      this._restingEl = null;
      this._els = {};
  
      this._injectStyles();
      this._buildModalAndCurtainDOM();
      this._bindGlobalEvents();
      this.ensureInjected();
    }
  
    /**
     * @returns {boolean} True when the quit confirmation dialog is visible.
     */
    isModalOpen() {
      return this._modalOpen;
    }
  
    /**
     * @returns {boolean} True when the 0%-GPU Sanctuary Resting screen is active.
     */
    isResting() {
      return this._restingOpen;
    }
  
    _injectStyles() {
      if (document.getElementById('vr-polish-ui-styles')) return;
      const style = document.createElement('style');
      style.id = 'vr-polish-ui-styles';
      style.textContent = `
        /* --- GILDED JOURNEY COMPLETE TITLE EMBLEM --- */
        .vr-complete-emblem {
          display: none;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin: 8px auto 14px;
          padding: 5px 16px;
          border-radius: 999px;
          border: 1px solid rgba(242, 214, 134, 0.62);
          background: linear-gradient(135deg, rgba(242, 214, 134, 0.16), rgba(52, 211, 140, 0.12));
          box-shadow: 0 0 22px rgba(242, 214, 134, 0.20), inset 0 1px 0 rgba(255, 248, 220, 0.25);
          color: #f8e5a7;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.28em;
          text-transform: uppercase;
          width: fit-content;
          pointer-events: none;
        }
        .vr-complete-emblem.is-unlocked {
          display: inline-flex;
        }
        .vr-complete-emblem::before,
        .vr-complete-emblem::after {
          content: '✦';
          color: #79f7b7;
          font-size: 11px;
        }
  
        /* --- SUBTLE SANCTUARY MENU ACTION BUTTONS --- */
        .vr-polish-btn {
          font-family: inherit;
          transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.15s ease;
        }
        .vr-polish-btn-fallback {
          display: block;
          width: 100%;
          padding: 11px 18px;
          margin-top: 8px;
          border-radius: 8px;
          background: rgba(10, 22, 16, 0.72);
          border: 1px solid rgba(196, 220, 184, 0.24);
          color: #e2eee5;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 13px;
          font-weight: 600;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          cursor: pointer;
          text-align: center;
        }
        .vr-polish-btn-fallback:hover {
          background: rgba(24, 50, 36, 0.88);
          border-color: rgba(132, 245, 188, 0.52);
          color: #ffffff;
        }
        .vr-polish-btn.vr-quit-btn {
          opacity: 0.86;
          border-color: rgba(230, 178, 128, 0.30);
        }
        .vr-polish-btn.vr-quit-btn:hover {
          opacity: 1;
          border-color: rgba(255, 138, 118, 0.62);
          background: rgba(68, 22, 20, 0.62);
          color: #ffe8e2;
        }
        .vr-polish-divider {
          width: 100%;
          height: 1px;
          margin: 6px 0 4px;
          background: linear-gradient(90deg, transparent, rgba(226, 204, 142, 0.28), transparent);
          pointer-events: none;
        }
  
        /* --- LIGHTWEIGHT QUIT CONFIRMATION MODAL --- */
        #vr-quit-modal {
          position: fixed;
          inset: 0;
          z-index: 9400;
          display: none;
          align-items: center;
          justify-content: center;
          background: rgba(3, 8, 6, 0.74);
          backdrop-filter: blur(8px);
          padding: 20px;
        }
        #vr-quit-modal.is-open {
          display: flex;
        }
        .vr-quit-card {
          width: min(420px, 92vw);
          padding: 28px 28px 24px;
          border-radius: 14px;
          background: linear-gradient(160deg, rgba(12, 25, 19, 0.96), rgba(7, 15, 12, 0.98));
          border: 1px solid rgba(232, 206, 134, 0.42);
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 244, 204, 0.16);
          text-align: center;
          color: #f2f6eb;
          font-family: 'Cinzel', 'Georgia', serif;
        }
        .vr-quit-eyebrow {
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.28em;
          text-transform: uppercase;
          color: #82ebb4;
          margin-bottom: 8px;
        }
        .vr-quit-title {
          font-size: 21px;
          letter-spacing: 0.16em;
          margin: 0 0 10px;
          color: #fbf3d9;
        }
        .vr-quit-copy {
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 13.5px;
          line-height: 1.55;
          color: #b4cbbd;
          margin: 0 0 22px;
        }
        .vr-quit-actions {
          display: flex;
          justify-content: center;
          gap: 12px;
        }
        .vr-modal-btn {
          min-width: 128px;
          padding: 10px 18px;
          border-radius: 8px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .vr-modal-btn.cancel {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(196, 224, 205, 0.30);
          color: #e6f2ea;
        }
        .vr-modal-btn.cancel:hover {
          background: rgba(255, 255, 255, 0.14);
        }
        .vr-modal-btn.confirm {
          background: linear-gradient(135deg, #a63a33, #7c2420);
          border: 1px solid rgba(255, 168, 154, 0.48);
          color: #fff3f0;
          box-shadow: 0 8px 22px rgba(132, 34, 30, 0.42);
        }
        .vr-modal-btn.confirm:hover {
          filter: brightness(1.14);
          transform: translateY(-1px);
        }
  
        /* --- ATMOSPHERIC 0%-GPU SANCTUARY RESTING SHUTDOWN CURTAIN --- */
        #vr-resting-curtain {
          position: fixed;
          inset: 0;
          z-index: 9800;
          display: none;
          align-items: center;
          justify-content: center;
          background:
            radial-gradient(ellipse at 50% 35%, rgba(28, 72, 48, 0.48) 0%, rgba(7, 17, 13, 0.94) 58%, #030705 100%);
          color: #f4f7ec;
          text-align: center;
          padding: 24px;
          opacity: 0;
          transition: opacity 0.65s ease;
        }
        #vr-resting-curtain.is-open {
          display: flex;
        }
        #vr-resting-curtain.is-visible {
          opacity: 1;
        }
        .vr-rest-panel {
          width: min(500px, 92vw);
          padding: 40px 36px 34px;
          border-radius: 18px;
          background: linear-gradient(165deg, rgba(10, 22, 17, 0.88), rgba(5, 11, 9, 0.94));
          border: 1px solid rgba(232, 206, 134, 0.38);
          box-shadow: 0 32px 84px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 246, 212, 0.16);
        }
        .vr-rest-sigil {
          width: 44px;
          height: 44px;
          margin: 0 auto 16px;
          border-radius: 50%;
          border: 1.5px solid rgba(116, 245, 178, 0.55);
          background: radial-gradient(circle, rgba(116, 245, 178, 0.22), transparent 72%);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #f4df9b;
          font-size: 18px;
          box-shadow: 0 0 28px rgba(74, 240, 158, 0.22);
        }
        .vr-rest-tag {
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.30em;
          text-transform: uppercase;
          color: #79eeb0;
          margin-bottom: 10px;
        }
        .vr-rest-title {
          font-family: 'Cinzel', 'Georgia', serif;
          font-size: clamp(24px, 3vw, 31px);
          letter-spacing: 0.20em;
          color: #fbf3d9;
          margin: 0 0 12px;
        }
        .vr-rest-desc {
          font-family: 'Georgia', serif;
          font-size: 15px;
          line-height: 1.65;
          color: #b4cbbd;
          margin: 0 0 28px;
        }
        .vr-rest-btn {
          padding: 12px 26px;
          border-radius: 8px;
          background: linear-gradient(135deg, #238c59, #186440);
          border: 1px solid rgba(145, 255, 198, 0.52);
          color: #f4fff8;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          cursor: pointer;
          box-shadow: 0 10px 28px rgba(20, 114, 68, 0.38);
          transition: all 0.2s ease;
        }
        .vr-rest-btn:hover {
          filter: brightness(1.12);
          transform: translateY(-1px);
        }
      `;
      document.head.appendChild(style);
      this._styleEl = style;
    }
  
    _buildModalAndCurtainDOM() {
      // 1. Mid-Session Quit Confirmation Modal
      const modal = document.createElement('div');
      modal.id = 'vr-quit-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-hidden', 'true');
      modal.innerHTML = `
        <div class="vr-quit-card">
          <div class="vr-quit-eyebrow">VERDANT RIFT</div>
          <h3 class="vr-quit-title">LEAVE THE SANCTUARY?</h3>
          <p class="vr-quit-copy" data-el="quitCopy">
            Your Wayshrines, Memory Echoes, and playtime will be saved before closing.
          </p>
          <div class="vr-quit-actions">
            <button type="button" class="vr-modal-btn cancel" data-el="btnCancelQuit">Stay</button>
            <button type="button" class="vr-modal-btn confirm" data-el="btnConfirmQuit">Quit Game</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      this._modalEl = modal;
  
      // 2. Atmospheric 0%-GPU Sanctuary Resting Shutdown Curtain
      const curtain = document.createElement('div');
      curtain.id = 'vr-resting-curtain';
      curtain.setAttribute('aria-hidden', 'true');
      curtain.innerHTML = `
        <div class="vr-rest-panel">
          <div class="vr-rest-sigil" aria-hidden="true">✦</div>
          <div class="vr-rest-tag">PROGRESS SAVED</div>
          <h2 class="vr-rest-title">SANCTUARY RESTING</h2>
          <p class="vr-rest-desc">
            The render engine has been gracefully suspended and your journey is preserved.<br>
            You may safely close this tab at any time.
          </p>
          <button type="button" class="vr-rest-btn" data-el="btnReturnSanctuary">Return to Sanctuary</button>
        </div>
      `;
      document.body.appendChild(curtain);
      this._restingEl = curtain;
  
      this._els.quitCopy = modal.querySelector('[data-el="quitCopy"]');
      this._els.btnCancelQuit = modal.querySelector('[data-el="btnCancelQuit"]');
      this._els.btnConfirmQuit = modal.querySelector('[data-el="btnConfirmQuit"]');
      this._els.btnReturnSanctuary = curtain.querySelector('[data-el="btnReturnSanctuary"]');
    }
  
    _bindGlobalEvents() {
      this._onCancelClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._playClick();
        this.hideQuitConfirmation();
      };
  
      this._onConfirmClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._playClick();
        this.hideQuitConfirmation();
        if (typeof this.onConfirmQuit === 'function') {
          this.onConfirmQuit();
        }
      };
  
      this._onModalBackdropClick = (e) => {
        if (e.target === this._modalEl) {
          this._playClick();
          this.hideQuitConfirmation();
        }
      };
  
      this._onWakeClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._playClick();
        this.hideRestingCurtain();
        if (typeof this.onWakeFromRest === 'function') {
          this.onWakeFromRest();
        }
      };
  
      this._onKeyDown = (e) => {
        if (this._modalOpen && e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this._playClick();
          this.hideQuitConfirmation();
        }
      };
  
      this._els.btnCancelQuit.addEventListener('click', this._onCancelClick);
      this._els.btnConfirmQuit.addEventListener('click', this._onConfirmClick);
      this._modalEl.addEventListener('click', this._onModalBackdropClick);
      this._els.btnReturnSanctuary.addEventListener('click', this._onWakeClick);
      window.addEventListener('keydown', this._onKeyDown, true);
    }
  
    _playClick() {
      if (typeof this.onUIClick === 'function') {
        this.onUIClick();
      }
    }
  
    _cloneButtonVisualStyle(referenceBtn, label, extraClasses = []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
  
      if (referenceBtn && referenceBtn.className) {
        // Preserve native sanctuary menu button classes (excluding primary/highlight variants)
        const tokens = referenceBtn.className
          .split(/\s+/)
          .filter((cls) => cls && !/primary|accent|cta|hidden|disabled/i.test(cls));
        if (tokens.length > 0) {
          btn.className = `${tokens.join(' ')} vr-polish-btn ${extraClasses.join(' ')}`.trim();
        } else {
          btn.className = `vr-polish-btn vr-polish-btn-fallback ${extraClasses.join(' ')}`.trim();
        }
      } else {
        btn.className = `vr-polish-btn vr-polish-btn-fallback ${extraClasses.join(' ')}`.trim();
      }
  
      return btn;
    }
  
    _findMainMenuRoot() {
      const direct = findElementBySelectors(MAIN_MENU_ROOT_SELECTORS);
      if (direct) return direct;
      const newBtn = findButtonByText(document.body, ['new journey', 'begin journey', 'start journey']);
      return newBtn ? newBtn.closest('section, aside, div[id], .overlay, .screen') || newBtn.parentElement : null;
    }
  
    _findPauseMenuRoot() {
      const direct = findElementBySelectors(PAUSE_MENU_ROOT_SELECTORS);
      if (direct) return direct;
      const resumeBtn = findButtonByText(document.body, ['resume', 'return to wayshrine']);
      return resumeBtn ? resumeBtn.closest('section, aside, div[id], .overlay, .screen') || resumeBtn.parentElement : null;
    }
  
    /**
     * Idempotently injects the Main Menu (`JOURNEY COMPLETE` emblem, `Replay Intro`, `Quit Game`)
     * and Pause Menu (`Return to Main Menu` if absent, `Quit Game`) controls into the live DOM.
     */
    ensureInjected() {
      this._injectMainMenuControls();
      this._injectPauseMenuControls();
      this.syncCompletionBadge(this._journeyComplete);
    }
  
    _injectMainMenuControls() {
      const menuRoot = this._findMainMenuRoot();
      if (!menuRoot) return;
  
      // 1. Gilded JOURNEY COMPLETE Emblem beneath the main title heading
      if (!this._completionBadgeEl) {
        const badge = document.createElement('div');
        badge.id = 'vr-journey-complete-emblem';
        badge.className = 'vr-complete-emblem';
        badge.textContent = 'JOURNEY COMPLETE';
  
        const heading = menuRoot.querySelector('h1, .game-title, .menu-title, .title');
        if (heading && heading.parentElement) {
          heading.insertAdjacentElement('afterend', badge);
        } else {
          menuRoot.prepend(badge);
        }
        this._completionBadgeEl = badge;
        this._injectedNodes.push(badge);
      }
  
      // 2. Locate vertical navigation stack & style reference button (e.g., Settings or New Journey)
      const refBtn =
        findButtonByText(menuRoot, ['settings', 'lore', 'chapters', 'wayshrines']) ||
        findButtonByText(menuRoot, ['new journey', 'continue']);
      const navContainer = refBtn ? refBtn.parentElement : menuRoot;
      if (!navContainer) return;
  
      if (!this._replayIntroBtn) {
        const replayBtn = this._cloneButtonVisualStyle(refBtn, 'Replay Intro');
        replayBtn.id = 'vr-btn-replay-intro';
        replayBtn.addEventListener('click', (e) => {
          e.preventDefault();
          this._playClick();
          if (typeof this.onReplayIntro === 'function') {
            this.onReplayIntro();
          }
        });
        navContainer.appendChild(replayBtn);
        this._replayIntroBtn = replayBtn;
        this._injectedNodes.push(replayBtn);
      }
  
      if (!this._mainQuitBtn) {
        const divider = document.createElement('div');
        divider.className = 'vr-polish-divider';
        navContainer.appendChild(divider);
        this._injectedNodes.push(divider);
  
        const quitBtn = this._cloneButtonVisualStyle(refBtn, 'Quit Game', ['vr-quit-btn']);
        quitBtn.id = 'vr-btn-main-quit';
        quitBtn.addEventListener('click', (e) => {
          e.preventDefault();
          this._playClick();
          if (typeof this.onConfirmQuit === 'function') {
            this.onConfirmQuit();
          }
        });
        navContainer.appendChild(quitBtn);
        this._mainQuitBtn = quitBtn;
        this._injectedNodes.push(quitBtn);
      }
    }
  
    _injectPauseMenuControls() {
      const pauseRoot = this._findPauseMenuRoot();
      if (!pauseRoot) return;
  
      const refBtn =
        findButtonByText(pauseRoot, ['return to main menu', 'main menu', 'settings']) ||
        findButtonByText(pauseRoot, ['return to wayshrine', 'resume']);
      const navContainer = refBtn ? refBtn.parentElement : pauseRoot;
      if (!navContainer) return;
  
      // Guarantee `Return to Main Menu` exists in the Pause stack
      const existingMainMenuBtn = findButtonByText(pauseRoot, ['main menu', 'title screen']);
      if (!existingMainMenuBtn && !this._pauseMenuBtn) {
        const menuBtn = this._cloneButtonVisualStyle(refBtn, 'Return to Main Menu');
        menuBtn.id = 'vr-btn-pause-main-menu';
        menuBtn.addEventListener('click', (e) => {
          e.preventDefault();
          this._playClick();
          if (typeof this.onReturnToMenu === 'function') {
            this.onReturnToMenu();
          }
        });
        navContainer.appendChild(menuBtn);
        this._pauseMenuBtn = menuBtn;
        this._injectedNodes.push(menuBtn);
      }
  
      // Add `Quit Game` at the bottom of the Pause stack (opens mid-session confirmation modal)
      if (!this._pauseQuitBtn) {
        const divider = document.createElement('div');
        divider.className = 'vr-polish-divider';
        navContainer.appendChild(divider);
        this._injectedNodes.push(divider);
  
        const quitBtn = this._cloneButtonVisualStyle(refBtn, 'Quit Game', ['vr-quit-btn']);
        quitBtn.id = 'vr-btn-pause-quit';
        quitBtn.addEventListener('click', (e) => {
          e.preventDefault();
          this._playClick();
          this.showQuitConfirmation(
            'Your current Wayshrine progress, Memory Echoes, and playtime will be saved before closing.'
          );
        });
        navContainer.appendChild(quitBtn);
        this._pauseQuitBtn = quitBtn;
        this._injectedNodes.push(quitBtn);
      }
    }
  
    /**
     * Unlocks or hides the gilded `JOURNEY COMPLETE` emblem on the Main Menu title screen.
     *
     * @param {boolean} isComplete
     */
    syncCompletionBadge(isComplete) {
      this._journeyComplete = Boolean(isComplete);
      if (this._completionBadgeEl) {
        this._completionBadgeEl.classList.toggle('is-unlocked', this._journeyComplete);
      }
    }
  
    /**
     * Opens the lightweight gilded-glass Quit Confirmation Modal (used from Pause Menu).
     *
     * @param {string} [message]
     */
    showQuitConfirmation(message) {
      if (message && this._els.quitCopy) {
        this._els.quitCopy.textContent = message;
      }
      this._modalOpen = true;
      this._modalEl.classList.add('is-open');
      this._modalEl.setAttribute('aria-hidden', 'false');
      if (this._els.btnCancelQuit) {
        this._els.btnCancelQuit.focus();
      }
    }
  
    /**
     * Closes the Quit Confirmation Modal.
     */
    hideQuitConfirmation() {
      this._modalOpen = false;
      if (this._modalEl) {
        this._modalEl.classList.remove('is-open');
        this._modalEl.setAttribute('aria-hidden', 'true');
      }
    }
  
    /**
     * Displays the atmospheric "Sanctuary Resting — Progress Saved" shutdown curtain.
     * Rendered using pure CSS so the WebGL render loop can remain 100% stopped (0% GPU/CPU).
     */
    showRestingCurtain() {
      this.hideQuitConfirmation();
      this._restingOpen = true;
      this._restingEl.classList.add('is-open');
      this._restingEl.setAttribute('aria-hidden', 'false');
      // Trigger smooth CSS opacity fade on next paint frame
      requestAnimationFrame(() => {
        if (this._restingOpen && this._restingEl) {
          this._restingEl.classList.add('is-visible');
        }
      });
    }
  
    /**
     * Hides the Sanctuary Resting curtain when the player clicks `Return to Sanctuary`.
     */
    hideRestingCurtain() {
      this._restingOpen = false;
      if (this._restingEl) {
        this._restingEl.classList.remove('is-visible', 'is-open');
        this._restingEl.setAttribute('aria-hidden', 'true');
      }
    }
  
    /**
     * Removes all injected DOM nodes, modals, curtains, styles, and listeners cleanly.
     */
    dispose() {
      this.hideQuitConfirmation();
      this.hideRestingCurtain();
  
      window.removeEventListener('keydown', this._onKeyDown, true);
      if (this._els.btnCancelQuit) this._els.btnCancelQuit.removeEventListener('click', this._onCancelClick);
      if (this._els.btnConfirmQuit) this._els.btnConfirmQuit.removeEventListener('click', this._onConfirmClick);
      if (this._modalEl) this._modalEl.removeEventListener('click', this._onModalBackdropClick);
      if (this._els.btnReturnSanctuary) this._els.btnReturnSanctuary.removeEventListener('click', this._onWakeClick);
  
      for (let i = 0; i < this._injectedNodes.length; i++) {
        const node = this._injectedNodes[i];
        if (node && node.parentNode) node.parentNode.removeChild(node);
      }
      this._injectedNodes.length = 0;
  
      if (this._modalEl && this._modalEl.parentNode) this._modalEl.parentNode.removeChild(this._modalEl);
      if (this._restingEl && this._restingEl.parentNode) this._restingEl.parentNode.removeChild(this._restingEl);
      if (this._styleEl && this._styleEl.parentNode) this._styleEl.parentNode.removeChild(this._styleEl);
  
      this._modalEl = null;
      this._restingEl = null;
      this._styleEl = null;
      this._els = {};
    }
  }