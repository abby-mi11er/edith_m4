/**
 * Edith Drive Detection
 *
 * Scans mounted volumes for `.edith_drive.json` sentinel files to detect an
 * Edith Drive. Provides a polling loop that triggers auto-index when a drive
 * is mounted and notifies the UI when a drive is removed.
 */

const fs = require("fs");
const path = require("path");
const http = require("http");

const VOLUMES = "/Volumes";
const SENTINEL = ".edith_drive.json";

/**
 * Scan /Volumes for a mounted Edith Drive.
 * @returns {{ drivePath: string, dataRoot: string, driveId: string } | null}
 */
function findEdithDrive() {
    if (!fs.existsSync(VOLUMES)) return null;

    let mounts;
    try {
        mounts = fs.readdirSync(VOLUMES).map((name) => path.join(VOLUMES, name));
    } catch {
        return null;
    }

    for (const m of mounts) {
        const sentinelPath = path.join(m, SENTINEL);
        if (!fs.existsSync(sentinelPath)) continue;

        try {
            const meta = JSON.parse(fs.readFileSync(sentinelPath, "utf8"));
            if (meta.edith_drive !== true) continue;

            const dataRoot = meta.data_root_hint
                ? path.join(m, meta.data_root_hint)
                : path.join(m, "Edith Library");

            return {
                drivePath: m,
                dataRoot,
                driveId: meta.drive_id || "unknown",
                createdAt: meta.created_at || "",
            };
        } catch {
            continue;
        }
    }
    return null;
}

/**
 * Initialize a new Edith Drive on a given volume.
 * Creates the sentinel file and the data library folder.
 * @param {string} volumePath - e.g. "/Volumes/MyDrive"
 * @param {string} [libraryName="Edith Library"]
 * @returns {{ ok: boolean, error?: string }}
 */
function initEdithDrive(volumePath, libraryName = "Edith Library") {
    try {
        const crypto = require("crypto");
        const driveId = `edith-${crypto.randomBytes(4).toString("hex")}`;
        const sentinel = {
            edith_drive: true,
            drive_id: driveId,
            created_at: new Date().toISOString().slice(0, 10),
            data_root_hint: libraryName,
        };

        const sentinelPath = path.join(volumePath, SENTINEL);
        fs.writeFileSync(sentinelPath, JSON.stringify(sentinel, null, 2), "utf8");

        const libPath = path.join(volumePath, libraryName);
        if (!fs.existsSync(libPath)) {
            fs.mkdirSync(libPath, { recursive: true });
        }

        return { ok: true, driveId, sentinelPath, dataRoot: libPath };
    } catch (err) {
        return { ok: false, error: String(err) };
    }
}

/**
 * Post JSON to the backend.
 * @param {number} port
 * @param {string} urlPath
 * @param {object} body
 * @returns {Promise<{ok: boolean, status?: number}>}
 */
function postBackend(port, urlPath, body = {}) {
    const data = JSON.stringify(body);
    return new Promise((resolve) => {
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port,
                path: urlPath,
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(data),
                },
                timeout: 5000,
            },
            (res) => {
                res.resume();
                resolve({ ok: res.statusCode >= 200 && res.statusCode < 400, status: res.statusCode });
            }
        );
        req.on("error", () => resolve({ ok: false }));
        req.on("timeout", () => {
            req.destroy();
            resolve({ ok: false });
        });
        req.write(data);
        req.end();
    });
}

/**
 * Start polling for Edith Drive mount/unmount.
 * @param {object} opts
 * @param {number} opts.port - Backend port
 * @param {number} [opts.intervalMs=1500]
 * @param {(event: {type: string, drive?: object}) => void} [opts.onEvent] - Callback for UI notification
 * @returns {{ stop: () => void }}
 */
function startDrivePolling({ port, intervalMs = 1500, onEvent }) {
    let lastDrivePath = null;
    let lastDriveInfo = null;

    const poll = async () => {
        const found = findEdithDrive();
        const currentPath = found?.drivePath ?? null;

        // Drive mounted
        if (currentPath && currentPath !== lastDrivePath) {
            lastDrivePath = currentPath;
            lastDriveInfo = found;

            // Tell backend to switch data root
            await postBackend(port, "/api/set_data_root", { data_root: found.dataRoot });

            // Trigger incremental index
            await postBackend(port, "/api/index/run", { force: false });

            if (onEvent) {
                onEvent({
                    type: "drive_mounted",
                    drive: found,
                });
            }
        }

        // Drive removed
        if (!currentPath && lastDrivePath) {
            const lost = lastDriveInfo;
            lastDrivePath = null;
            lastDriveInfo = null;

            await postBackend(port, "/api/drive_lost", {});

            if (onEvent) {
                onEvent({
                    type: "drive_unmounted",
                    drive: lost,
                });
            }
        }

        // Fix 4: Sync Electron poll state → backend BoltHeartbeat
        // This eliminates redundant dual-polling by feeding the backend
        // from the Electron process that already detects mount/unmount.
        await postBackend(port, "/api/bolt/heartbeat-sync", {
            connected: currentPath !== null,
            path: currentPath || "",
            drive_id: found?.driveId || "",
            source: "electron_poll",
        }).catch(() => { /* Backend may not have this endpoint yet */ });

    };

    const timer = setInterval(poll, intervalMs);
    // Initial check
    poll().catch(() => { });

    return {
        stop: () => clearInterval(timer),
        getStatus: () => ({
            mounted: lastDrivePath !== null,
            drivePath: lastDrivePath,
            driveId: lastDriveInfo?.driveId ?? null,
            dataRoot: lastDriveInfo?.dataRoot ?? null,
        }),
    };
}

module.exports = {
    findEdithDrive,
    initEdithDrive,
    startDrivePolling,
    postBackend,
};
