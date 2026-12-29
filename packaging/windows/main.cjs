const {app,BrowserWindow,protocol,net}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'mitti',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
app.whenReady().then(()=>{
  const root=path.join(__dirname,'game');
  protocol.handle('mitti',request=>{
    const url=new URL(request.url);
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(url.host!=='game'||!file.startsWith(root+path.sep)) return new Response(null,{status:403});
    return net.fetch(pathToFileURL(file).href);
  });
  const win=new BrowserWindow({width:1440,height:900,autoHideMenuBar:true,backgroundColor:'#15191c',icon:path.join(__dirname,'icon.png'),
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.loadURL('mitti://game/index.html');
});
app.on('window-all-closed',()=>app.quit());
