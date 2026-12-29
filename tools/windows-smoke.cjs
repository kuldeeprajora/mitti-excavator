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
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('[data-m=dam]',{timeout:95000});
    await page.click('[data-m=dam]');
    await page.click('#bHelpX');
    await page.keyboard.press('c');
    await delay(2500);
    await page.screenshot({path:'evidence/playing.jpg'});
    await page.keyboard.press('t');
    await page.waitForFunction(()=>window.__game.active===1);
    await page.click('#bPause');
    await page.click('#pauseSettings');
    await page.click('#applySettings');
    await page.click('#bResume');
    console.log(await page.evaluate(()=>[__game.state,__game.stats,__game.M.tip]));
  }finally{
    console.log((await page.locator('body').innerText()).slice(0,500));
    await page.screenshot({path:'evidence/window.jpg'});
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exit(1)});
