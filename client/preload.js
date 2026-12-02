const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('gameInfo', { version: '1.0.0' });
