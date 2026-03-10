const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("edithDesktop", {
  getStatus: () => ipcRenderer.invoke("edith:getStatus"),
  restartBackend: () => ipcRenderer.invoke("edith:restartBackend"),
  getSetupState: () => ipcRenderer.invoke("edith:getSetupState"),
  saveSetup: (payload) => ipcRenderer.invoke("edith:saveSetup", payload),
  openSetup: () => ipcRenderer.invoke("edith:openSetup"),
  showInfo: (message) => ipcRenderer.invoke("edith:showInfo", message),
  clipboardReadText: () => ipcRenderer.invoke("edith:clipboardReadText"),
  pickDataFolder: (payload) => ipcRenderer.invoke("edith:pickDataFolder", payload),
  driveStatus: () => ipcRenderer.invoke("edith:driveStatus"),
  initDrive: (payload) => ipcRenderer.invoke("edith:initDrive", payload),
  onDriveEvent: (callback) => {
    ipcRenderer.on("edith:driveEvent", (_event, data) => callback(data));
  },
  // §HAPTIC: Trackpad haptic feedback for ForensicWorkbench and UI events
  // type: "light" | "medium" | "strong" | "alignment" | "levelChange"
  haptic: (type) => ipcRenderer.invoke("edith:haptic", type),
});

