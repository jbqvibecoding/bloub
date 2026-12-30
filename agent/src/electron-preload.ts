import { contextBridge, ipcRenderer } from 'electron'
import type { HostMessage } from './bridge.js'

// The page starts in the right state. A command line would be too short for drawings.
contextBridge.exposeInMainWorld('agentAvatarOptions', ipcRenderer.sendSync('agent-avatar-options'))
contextBridge.exposeInMainWorld('agentAvatarHost', {
  postMessage: (message: string) => ipcRenderer.send('agent-avatar', JSON.parse(message)),
})
ipcRenderer.on('agent-avatar', (_event, message: HostMessage) => window.postMessage(message, '*'))
