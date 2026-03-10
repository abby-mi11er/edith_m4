/** Global type declarations for the Edith Desktop bridge (Electron preload). */

export { }

declare global {
    interface Window {
        edithDesktop?: {
            getStatus: () => Promise<any>
            restartBackend: () => Promise<any>
            getSetupState: () => Promise<any>
            saveSetup: (payload: any) => Promise<any>
            openSetup: () => Promise<any>
            showInfo: (message: string) => Promise<any>
            clipboardReadText: () => Promise<any>
            pickDataFolder: (payload?: any) => Promise<any>
            driveStatus: () => Promise<any>
            initDrive: (payload: any) => Promise<any>
            onDriveEvent: (cb: (event: any) => void) => void
            haptic: (type: 'light' | 'medium' | 'strong' | 'alignment' | 'levelChange') => Promise<any>
        }
    }
}
