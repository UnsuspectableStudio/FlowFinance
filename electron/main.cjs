const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');

let serverProc = null;
let mainWindow = null;

function isPortOpen(port) {
  return new Promise(resolve => {
    const socket = new net.Socket();
    socket.setTimeout(250);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, '127.0.0.1');
  });
}

async function waitForServer(port, retries = 40) {
  for (let i = 0; i < retries; i++) {
    if (await isPortOpen(port)) return true;
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

function getAppBaseDir() {
  if (app.isPackaged) {
    return process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
  }
  return path.resolve(__dirname, '..');
}

function startBackend() {
  const serverEntry = app.isPackaged
    ? path.join(process.resourcesPath, 'server', 'index.cjs')
    : path.resolve(__dirname, '..', 'release', 'FlowFinance', 'server', 'index.cjs');

  const workDir = getAppBaseDir();
  const dataDir = path.join(workDir, 'data');
  fs.mkdirSync(path.join(dataDir, 'backup'), { recursive: true });

  serverProc = spawn(process.execPath, [serverEntry], {
    cwd: workDir,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT: '3001', FLOWFINANCE_DATA_DIR: dataDir },
    stdio: 'ignore',
    windowsHide: true,
  });
}

async function createWindow() {
  const alreadyRunning = await isPortOpen(3001);
  if (!alreadyRunning) {
    startBackend();
    await waitForServer(3001);
  }

  const iconPng = app.isPackaged
    ? path.join(process.resourcesPath, 'assets', 'icon.png')
    : path.resolve(__dirname, '..', 'assets', 'icon.png');
  const iconIco = app.isPackaged
    ? path.join(process.resourcesPath, 'assets', 'icon.ico')
    : path.resolve(__dirname, '..', 'assets', 'icon.ico');
  const windowIcon = fs.existsSync(iconPng) ? iconPng : fs.existsSync(iconIco) ? iconIco : undefined;

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'FlowFinance — Personal Finance & Budget Studio',
    icon: windowIcon,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL('http://localhost:3001');
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) {
    try {
      serverProc.kill();
    } catch {}
  }
  app.quit();
});
