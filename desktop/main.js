const { app, BrowserWindow, Menu, protocol, net, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..', 'app');
// 固定のオリジンにして、保存データ(localStorage / IndexedDB)を安定させる
protocol.registerSchemesAsPrivileged([{ scheme: 'mathprint', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

async function savePDF(win) {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'PDFとして保存', defaultPath: 'mathprint.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (canceled) return;
  try {
    fs.writeFileSync(filePath, await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }));
  } catch (e) {
    dialog.showErrorBox('PDFを保存できませんでした', String(e.message || e));
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600,
    icon: process.platform === 'linux' && !app.isPackaged ? path.join(__dirname, '..', 'icon.png') : undefined
  });
  const external = url => { if (/^(https?|mailto):/.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('mathprint://app/')) { e.preventDefault(); external(url); } });
  win.loadURL('mathprint://app/index.html');
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'ファイル', submenu: [
      { label: 'PDFとして保存…', click: (_i, w) => w && savePDF(w) },
      { label: '印刷…', click: (_i, w) => w && w.webContents.print() },
      { type: 'separator' },
      mac ? { role: 'close', label: 'ウィンドウを閉じる' } : { role: 'quit', label: '終了' }
    ] },
    { role: 'editMenu', label: '編集' },
    { label: '表示', submenu: [
      { role: 'reload', label: '再読み込み' }, { type: 'separator' },
      { role: 'zoomIn', label: '拡大' }, { role: 'zoomOut', label: '縮小' }, { role: 'resetZoom', label: '実際のサイズ' },
      { type: 'separator' }, { role: 'togglefullscreen', label: '全画面表示' }, { role: 'toggleDevTools', label: '開発者ツール' }
    ] },
    { role: 'windowMenu', label: 'ウィンドウ' }
  ]));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [w] = BrowserWindow.getAllWindows();
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  app.whenReady().then(() => {
    protocol.handle('mathprint', req => {
      const file = path.join(root, decodeURIComponent(new URL(req.url).pathname));
      if (!file.startsWith(root + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    buildMenu();
    createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
