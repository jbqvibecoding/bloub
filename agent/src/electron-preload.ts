import { contextBridge, ipcRenderer } from 'electron'
import type { HostMessage } from './bridge.js'

/** Argument that carries the first options, so the page starts in the right state. */
const PREFIX = '--agent-avatar='

const argument = process.argv.find((text) => text.startsWith(PREFIX)) ?? `${PREFIX}{}`

contextBridge.exposeInMainWorld(
  'agentAvatarOptions',
  JSON.parse(decodeURIComponent(argument.slice(PREFIX.length))),
)
contextBridge.exposeInMainWorld('agentAvatarHost', {
  postMessage: (message: string) => ipcRenderer.send('agent-avatar', JSON.parse(message)),
})
ipcRenderer.on('agent-avatar', (_event, message: HostMessage) => window.postMessage(message, '*'))
