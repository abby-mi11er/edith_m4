/**
 * Electron Desktop Improvements Module
 * ======================================
 * Enhancements for electron/main.js:
 *   5.1  Graceful backend shutdown
 *   5.2  Backend crash recovery with UI notification
 *   5.3  Offline mode with cached responses
 *   5.4  System tray with quick actions
 *   5.5  Native notifications
 *   5.6  Multi-window support
 *   5.7  Keyboard-first navigation (global shortcuts)
 *   5.8  Enhanced app sandboxing
 *   5.9  Splash screen with loading progress
 *   5.10 Auto-update with release notes
 */

const { app, BrowserWindow, Tray, Menu, Notification, globalShortcut, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

// ---------------------------------------------------------------------------
// 5.1  Graceful Backend Shutdown
// ---------------------------------------------------------------------------

class GracefulShutdown {
    constructor(backendProcess) {
        this.backendProcess = backendProcess;
        this.shutdownTimeout = 10000; // 10 seconds
        this.isShuttingDown = false;
    }

    async shutdown() {
        if (this.isShuttingDown) return;
        this.isShuttingDown = true;

        console.log('[shutdown] Initiating graceful backend shutdown...');

        if (!this.backendProcess) {
            console.log('[shutdown] No backend process to stop');
            return;
        }

        // Phase 1: Send SIGTERM and wait for graceful exit
        try {
            this.backendProcess.kill('SIGTERM');
        } catch (e) {
            console.log('[shutdown] SIGTERM failed:', e.message);
        }

        // Phase 2: Wait for process exit with timeout
        const exitPromise = new Promise((resolve) => {
            const timeout = setTimeout(() => {
                console.log('[shutdown] Timeout — force killing backend');
                try {
                    this.backendProcess.kill('SIGKILL');
                } catch (e) { /* ignore */ }
                resolve('force_killed');
            }, this.shutdownTimeout);

            this.backendProcess.on('exit', () => {
                clearTimeout(timeout);
                resolve('graceful');
            });
        });

        const result = await exitPromise;
        console.log(`[shutdown] Backend stopped: ${result}`);
        return result;
    }
}

// ---------------------------------------------------------------------------
// 5.2  Backend Crash Recovery
// ---------------------------------------------------------------------------

class CrashRecovery {
    constructor(options = {}) {
        this.maxRetries = options.maxRetries || 3;
        this.retryDelay = options.retryDelay || 2000;
        this.retryCount = 0;
        this.onCrash = options.onCrash || (() => { });
        this.onRecovery = options.onRecovery || (() => { });
        this.startBackend = options.startBackend || (() => { });
    }

    handleCrash(exitCode) {
        console.log(`[crash-recovery] Backend exited with code ${exitCode}`);

        if (this.retryCount >= this.maxRetries) {
            console.log('[crash-recovery] Max retries exceeded');
            this.onCrash({ retries: this.retryCount, exitCode });
            return;
        }

        this.retryCount++;
        const delay = this.retryDelay * this.retryCount;
        console.log(`[crash-recovery] Retry ${this.retryCount}/${this.maxRetries} in ${delay}ms`);

        setTimeout(() => {
            try {
                this.startBackend();
                this.onRecovery({ retry: this.retryCount });
            } catch (e) {
                console.log('[crash-recovery] Restart failed:', e.message);
                this.handleCrash(-1);
            }
        }, delay);
    }

    reset() {
        this.retryCount = 0;
    }
}

// ---------------------------------------------------------------------------
// 5.3  Offline Mode
// ---------------------------------------------------------------------------

class OfflineCache {
    constructor(cacheDir) {
        this.cacheDir = cacheDir;
        this.cacheFile = path.join(cacheDir, 'offline_cache.json');
        this.cache = {};
        this._load();
    }

    _load() {
        try {
            if (fs.existsSync(this.cacheFile)) {
                this.cache = JSON.parse(fs.readFileSync(this.cacheFile, 'utf-8'));
            }
        } catch (e) {
            this.cache = {};
        }
    }

    save() {
        try {
            fs.mkdirSync(this.cacheDir, { recursive: true });
            fs.writeFileSync(this.cacheFile, JSON.stringify(this.cache, null, 2));
        } catch (e) {
            console.log('[offline] Cache save failed:', e.message);
        }
    }

    cacheResponse(query, response) {
        const key = this._hash(query);
        this.cache[key] = {
            query: query.substring(0, 200),
            response,
            timestamp: Date.now(),
        };
        // Keep cache under 1000 entries
        const keys = Object.keys(this.cache);
        if (keys.length > 1000) {
            const sorted = keys.sort((a, b) => this.cache[a].timestamp - this.cache[b].timestamp);
            for (let i = 0; i < keys.length - 1000; i++) {
                delete this.cache[sorted[i]];
            }
        }
        this.save();
    }

    getResponse(query) {
        const key = this._hash(query);
        return this.cache[key] || null;
    }

    _hash(text) {
        const crypto = require('crypto');
        return crypto.createHash('md5').update(text.toLowerCase().trim()).digest('hex');
    }

    get stats() {
        return {
            entries: Object.keys(this.cache).length,
            cacheFile: this.cacheFile,
        };
    }
}

// ---------------------------------------------------------------------------
// 5.4  System Tray
// ---------------------------------------------------------------------------

function createSystemTray(mainWindow) {
    // Create a 16x16 icon (will use app icon on macOS)
    const tray = new Tray(nativeImage.createEmpty());

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Show Edith',
            click: () => {
                mainWindow.show();
                mainWindow.focus();
            }
        },
        {
            label: 'Quick Chat',
            click: () => {
                mainWindow.show();
                mainWindow.focus();
                mainWindow.webContents.send('focus-chat');
            }
        },
        { type: 'separator' },
        {
            label: 'Library',
            click: () => {
                mainWindow.show();
                mainWindow.webContents.send('navigate', 'library');
            }
        },
        {
            label: 'Settings',
            click: () => {
                mainWindow.show();
                mainWindow.webContents.send('navigate', 'settings');
            }
        },
        { type: 'separator' },
        {
            label: 'Quit Edith',
            click: () => app.quit()
        }
    ]);

    tray.setToolTip('Edith — Your Research Assistant');
    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    });

    return tray;
}

// ---------------------------------------------------------------------------
// 5.5  Native Notifications
// ---------------------------------------------------------------------------

function showNotification(title, body, options = {}) {
    if (!Notification.isSupported()) return;

    const notification = new Notification({
        title,
        body,
        silent: options.silent || false,
        urgency: options.urgency || 'normal',
    });

    if (options.onClick) {
        notification.on('click', options.onClick);
    }

    notification.show();
    return notification;
}

// Notification presets
const EdithNotifications = {
    indexComplete: (stats) => showNotification(
        'Indexing Complete',
        `Processed ${stats.files} files, added ${stats.chunks} chunks`,
        { urgency: 'normal' }
    ),
    backendCrash: () => showNotification(
        'Backend Error',
        'The Edith backend has crashed. Attempting recovery...',
        { urgency: 'critical' }
    ),
    updateAvailable: (version) => showNotification(
        'Update Available',
        `Edith ${version} is ready to install`,
        { urgency: 'low' }
    ),
    driveDetected: (name) => showNotification(
        'Edith Drive Detected',
        `Found drive: ${name}`,
        { urgency: 'normal' }
    ),
};

// ---------------------------------------------------------------------------
// 5.7  Global Keyboard Shortcuts
// ---------------------------------------------------------------------------

function registerGlobalShortcuts(mainWindow) {
    // Toggle visibility
    globalShortcut.register('CommandOrControl+Shift+E', () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
        if (mainWindow.isVisible()) mainWindow.focus();
    });

    // Focus chat input
    globalShortcut.register('CommandOrControl+Shift+C', () => {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('focus-chat');
    });

    // Quick search
    globalShortcut.register('CommandOrControl+Shift+S', () => {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('focus-search');
    });
}

function unregisterGlobalShortcuts() {
    globalShortcut.unregisterAll();
}

// ---------------------------------------------------------------------------
// 5.8  Enhanced Sandbox Configuration
// ---------------------------------------------------------------------------

function getSandboxConfig() {
    return {
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            enableRemoteModule: false,
            preload: path.join(__dirname, 'preload.js'),
        },
    };
}

// ---------------------------------------------------------------------------
// 5.9  Splash Screen
// ---------------------------------------------------------------------------

function createSplashScreen() {
    const splash = new BrowserWindow({
        width: 400,
        height: 300,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
    });

    // Create inline HTML for splash (no external file needed)
    const splashHtml = `
    <html>
    <body style="margin:0; display:flex; justify-content:center; align-items:center;
                 height:100vh; background:rgba(15,15,25,0.95); border-radius:16px;
                 font-family:-apple-system,BlinkMacSystemFont,sans-serif; color:white;
                 flex-direction:column; -webkit-app-region:drag;">
        <div style="font-size:48px; font-weight:700; letter-spacing:-1px;
                    background:linear-gradient(135deg,#60a5fa,#a78bfa);
                    -webkit-background-clip:text; -webkit-text-fill-color:transparent;">
            Edith
        </div>
        <div id="status" style="font-size:13px; color:#94a3b8; margin-top:12px;">
            Starting backend...
        </div>
        <div style="margin-top:20px; width:200px; height:4px; background:#1e293b; border-radius:2px; overflow:hidden;">
            <div id="progress" style="width:0%; height:100%; background:linear-gradient(90deg,#60a5fa,#a78bfa);
                                       border-radius:2px; transition:width 0.5s ease;"></div>
        </div>
    </body>
    </html>`;

    splash.loadURL(`data:text/html;base64,${Buffer.from(splashHtml).toString('base64')}`);
    return splash;
}

function updateSplashProgress(splash, percent, statusText) {
    if (!splash || splash.isDestroyed()) return;
    splash.webContents.executeJavaScript(`
        document.getElementById('progress').style.width = '${percent}%';
        document.getElementById('status').textContent = '${statusText}';
    `).catch(() => { });
}

// ---------------------------------------------------------------------------
// 5.10  Auto-Update with Release Notes
// ---------------------------------------------------------------------------

function setupAutoUpdater(mainWindow) {
    try {
        const { autoUpdater } = require('electron-updater');

        autoUpdater.autoDownload = false;
        autoUpdater.autoInstallOnAppQuit = true;

        autoUpdater.on('update-available', (info) => {
            const releaseNotes = info.releaseNotes || 'Bug fixes and improvements';
            mainWindow.webContents.send('update-available', {
                version: info.version,
                releaseNotes,
                releaseDate: info.releaseDate,
            });
            EdithNotifications.updateAvailable(info.version);
        });

        autoUpdater.on('download-progress', (progress) => {
            mainWindow.webContents.send('update-progress', {
                percent: Math.round(progress.percent),
                transferred: progress.transferred,
                total: progress.total,
            });
        });

        autoUpdater.on('update-downloaded', (info) => {
            mainWindow.webContents.send('update-ready', {
                version: info.version,
            });
        });

        // Check for updates every 4 hours
        setInterval(() => {
            autoUpdater.checkForUpdates().catch(() => { });
        }, 4 * 60 * 60 * 1000);

        // Initial check after 30 seconds
        setTimeout(() => {
            autoUpdater.checkForUpdates().catch(() => { });
        }, 30000);

        return autoUpdater;
    } catch (e) {
        console.log('[auto-update] electron-updater not available:', e.message);
        return null;
    }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
    GracefulShutdown,
    CrashRecovery,
    OfflineCache,
    createSystemTray,
    showNotification,
    EdithNotifications,
    registerGlobalShortcuts,
    unregisterGlobalShortcuts,
    getSandboxConfig,
    createSplashScreen,
    updateSplashProgress,
    setupAutoUpdater,
};
