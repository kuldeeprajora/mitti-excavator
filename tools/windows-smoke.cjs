const {chromium}=require('playwright-core');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let browser;
  for(let i=0;i<60&&!browser;i++){
    await delay(1000);
    try{browser=await chromium.connectOverCDP('http://127.0.0.1:9222',{timeout:3000});}catch{}
  }
  if(!browser)throw Error('No Electron debugging endpoint');
  const page=browser.contexts()[0].pages()[0];
  page.on('console',m=>console.log(m.text().slice(0,400)));
  page.on('pageerror',console.error);
  page.on('requestfailed',r=>console.log(r.url(),r.failure()));
  try{
    await page.setViewportSize({width:640,height:400});
    await page.evaluate(()=>localStorage.setItem('mitti.q','low'));
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(()=>window.__game?.M.tip,undefined,{timeout:100000,polling:500});
    const result=await page.evaluate(async()=>{
      const g=window.__game;
      g.scale=.5;
      const wait=async f=>{
        const end=Date.now()+60000;
        while(!f()){if(Date.now()>end)throw Error('No change to game state');await new Promise(r=>setTimeout(r,250));}
      };
      const tap=q=>{const b=document.querySelector(q);if(!b)throw Error('No button '+q);b.click();};
      tap('[data-m=list]');
      const missions=document.querySelectorAll('#cards [data-m]').length;
      if(missions<5)throw Error('Missions list has '+missions);
      tap('#menuBack');
      tap('[data-m=free]');
      await wait(()=>g.state.mode==='play');
      for(const id of ['bHelpX','bCam','bSwitch','bPause','pauseSettings','applySettings','bResume'])
        document.getElementById(id).click();
      if(g.active!==1||!document.querySelector('#pause').hidden)throw Error('Switch or pause failed');
      const last=g.buf;
      await wait(()=>g.buf!==last);
      if(!g.M.tip.every(Number.isFinite)||!g.stats.tris)throw Error('Invalid scene');
      return {missions,state:g.state,vehicle:g.active,stats:g.stats,tip:g.M.tip};
    });
    console.log('PASS packaged game',result);
    require('node:fs').writeFileSync('evidence/game.json',JSON.stringify(result));
  }finally{
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exit(1)});
