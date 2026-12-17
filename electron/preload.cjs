const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desk', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => {
    const h = (_e, s) => cb(s);
    ipcRenderer.on('state', h);
    return () => ipcRenderer.removeListener('state', h);
  },
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  setApiKey: (key) => ipcRenderer.invoke('secrets:setApiKey', key),
  login: (platform) => ipcRenderer.invoke('account:login', platform),
  scan: (platform) => ipcRenderer.invoke('scan', platform),
  dismiss: (key, value) => ipcRenderer.invoke('inbox:dismiss', key, value),
  draft: (key, instruction) => ipcRenderer.invoke('inbox:draft', key, instruction),
  publish: (key, text) => ipcRenderer.invoke('inbox:publish', key, text),
  studioCreate: (title) => ipcRenderer.invoke('studio:create', title),
  studioDelete: (id) => ipcRenderer.invoke('studio:delete', id),
  studioSend: (id, mode, text) => ipcRenderer.invoke('studio:send', id, mode, text),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),
});
