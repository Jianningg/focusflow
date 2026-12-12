// Drives the local demo site in a headed Chromium under Xvfb and records it with ffmpeg x11grab.
// Run through run.sh; writes raw.mp4 and events.json into the current folder.
const { chromium } = require('playwright');
const fs = require('fs'); const { spawn } = require('child_process');
const API='http://localhost:4000/api/v1';
const api=async(p,b)=>{const r=await fetch(API+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json();};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const LECT=fs.readFileSync('lecture.mp4'), PLAYER=fs.readFileSync(__dirname+'/player.html');
const events=[]; let t0=0; const now=()=>(Date.now()-t0)/1000;
const ev=(type,extra={})=>{events.push({t:+now().toFixed(2),type,...extra});};
const CURSOR=`(()=>{if(window!==window.top)return;const add=()=>{if(document.getElementById('ffc'))return;const c=document.createElement('div');c.id='ffc';
c.style.cssText='position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-200px,-200px);transition:none';
c.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.8 7.2-2.6 1.3-3.8-7.3L4 20z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
document.documentElement.appendChild(c);
addEventListener('mousemove',e=>{c.style.transform='translate('+(e.clientX-4)+'px,'+(e.clientY-2)+'px)'},true);
addEventListener('mousedown',e=>{const r=document.createElement('div');r.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;border:3px solid rgba(37,99,235,.85);width:14px;height:14px;left:'+(e.clientX-7)+'px;top:'+(e.clientY-7)+'px;transition:all .5s ease-out;opacity:1';document.documentElement.appendChild(r);requestAnimationFrame(()=>{r.style.transform='scale(3.2)';r.style.opacity='0'});setTimeout(()=>r.remove(),600)},true);
const st=document.createElement('style');st.textContent='body{transition:transform .9s cubic-bezier(.4,0,.2,1)} ::-webkit-scrollbar{display:none}';document.documentElement.appendChild(st);};
if(document.readyState==='loading')addEventListener('DOMContentLoaded',add);else add();})()`;
async function center(page,loc){const b=await loc.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};}
async function moveTo(page,loc,steps=35){const c=await center(page,loc);await page.mouse.move(c.x,c.y,{steps});await sleep(350);return c;}
async function click(page,loc){const c=await moveTo(page,loc);await page.mouse.down();await sleep(90);await page.mouse.up();ev('click');await sleep(300);return c;}
async function zoom(page,loc,s){const h=await loc.elementHandle();await h.evaluate((el,s)=>{const r=el.getBoundingClientRect();const cx=r.left+r.width/2, cy=r.top+r.height/2;const ox=cx+scrollX, oy=cy+scrollY;const vw=innerWidth,vh=innerHeight;let dx=vw/2-cx,dy=vh/2-cy;document.body.style.transformOrigin=ox+'px '+oy+'px';document.body.style.transform='translate('+dx+'px,'+dy+'px) scale('+s+')';},s);ev('zoom');await sleep(1100);}
async function unzoom(page){await page.evaluate(()=>{document.body.style.transform='none'});await sleep(1000);}
async function scrollTo(page,loc,block='center'){await loc.evaluate((el,b)=>el.scrollIntoView({behavior:'smooth',block:b}),block);await sleep(1200);}
(async()=>{
 const tok={};for(const role of ['teacher','student'])tok[role]=(await api('/auth/login',{email:role+'@focusflow.local',password:'Demo-only-123',role})).token;
 const b=await chromium.launch({headless:false,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),env:{...process.env,LANGUAGE:'zh_TW',LANG:'zh_TW.UTF-8'},args:['--window-size=1920,1300','--disable-features=Translate,TranslateUI','--lang=zh-TW','--window-position=0,0','--force-device-scale-factor=1.25','--disable-infobars','--hide-scrollbars','--autoplay-policy=no-user-gesture-required','--noerrdialogs']});
 const ctx=await b.newContext({viewport:null,locale:'zh-TW'});
 await ctx.route('https://www.youtube-nocookie.com/**',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname.startsWith('/embed/'))return route.fulfill({status:200,contentType:'text/html',body:PLAYER});
   if(u.pathname==='/ffdemo/lecture.mp4'){const range=route.request().headers()['range'];let s=0,e=LECT.length-1;
     if(range){const m=/bytes=(\d*)-(\d*)/.exec(range);if(m[1])s=+m[1];if(m[2])e=+m[2];}
     return route.fulfill({status:range?206:200,headers:{'content-type':'video/mp4','accept-ranges':'bytes','content-length':String(e-s+1),...(range?{'content-range':`bytes ${s}-${e}/${LECT.length}`}:{})},body:LECT.subarray(s,e+1)});}
   return route.fulfill({status:404,body:''});});
 await ctx.addInitScript(CURSOR);
 const page=await ctx.newPage();
 // ---- teacher (prepared before recording starts)
 await page.addInitScript(t=>{if(!sessionStorage.getItem('ff.role'))sessionStorage.setItem('focusflow.token',t)},tok.teacher);
 await page.goto('http://localhost:4000/');await page.getByText('資料庫系統概觀').first().click();await page.getByRole('button',{name:'教材與名單管理'}).waitFor();await sleep(800);
 await page.mouse.move(700,600);
 const chrome=await page.evaluate(()=>Math.round((outerHeight-innerHeight)*devicePixelRatio));
 const cdp=await ctx.newCDPSession(page);const {windowId}=await cdp.send('Browser.getWindowForTarget');
 await cdp.send('Browser.setWindowBounds',{windowId,bounds:{left:0,top:0,width:1536,height:Math.round((1080+chrome)/1.25)}});await sleep(800);
 const inner=await page.evaluate(()=>[innerWidth*devicePixelRatio,innerHeight*devicePixelRatio]);console.log('chrome',chrome,inner);
 const rec=spawn('ffmpeg',['-loglevel','error','-y','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size','1920x1080','-i',process.env.DISPLAY+'.0+0,'+chrome,'-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','raw.mp4']);
 t0=Date.now()+300; await sleep(1500);
 ev('scene',{id:'t1'});
 await click(page,page.getByRole('button',{name:'教材與名單管理'}));
 await sleep(2500);
 const yt=page.locator('form',{has:page.getByText('YouTube 自動逐字稿')});
 ev('scene',{id:'t2'});await scrollTo(page,yt);await zoom(page,yt,1.55);
 await click(page,yt.getByLabel('影片標題'));await yt.getByLabel('影片標題').pressSequentially('1-1 資料庫系統概觀',{delay:130});
 await sleep(500);await click(page,yt.getByLabel('YouTube 網址或影片 ID'));await yt.getByLabel('YouTube 網址或影片 ID').pressSequentially('https://www.youtube.com/watch?v=ffDemoVid01',{delay:45});
 await sleep(1200);ev('scene',{id:'t3'});await click(page,yt.getByRole('button',{name:'開始處理'}));await sleep(2500);await unzoom(page);
 const status=page.locator('section',{has:page.getByRole('heading',{name:'教材處理狀態'})}).first();
 ev('scene',{id:'t4'});await scrollTo(page,status);await moveTo(page,status.getByRole('heading',{name:'教材處理狀態'}));
 await page.getByText('Gemini 自動逐字稿').first().waitFor({timeout:60000});ev('done');await sleep(600);
 const row=page.locator('.processing-row',{hasText:'Gemini 自動逐字稿'}).first();ev('scene',{id:'t5'});await zoom(page,row,1.5);await moveTo(page,row.locator('.status'));await sleep(3500);await unzoom(page);
 // ---- switch to student (transition hidden by a fade card in post)
 ev('cut');
 await page.evaluate(t=>{sessionStorage.setItem('focusflow.token',t);sessionStorage.setItem('ff.role','s')},tok.student);
 await page.goto('http://localhost:4000/');await page.getByText('資料庫系統概觀').first().click();await page.locator('iframe').waitFor();await sleep(2000);
 ev('scene',{id:'s1'});await page.mouse.move(600,500,{steps:30});await moveTo(page,page.locator('iframe'));await sleep(3000);
 const details=page.locator('details.mode-details');
 ev('scene',{id:'s2'});await scrollTo(page,details,'end');await click(page,details.locator('summary'));await sleep(800);
 const sel=details.locator('select');await moveTo(page,sel);await sel.selectOption('gemini');ev('click');await sleep(1200);
 const banner=page.getByText('生成式 AI 回答（Gemini）').first();await scrollTo(page,banner,'center');await zoom(page,banner,1.6);await moveTo(page,banner);await sleep(3500);await unzoom(page);
 ev('scene',{id:'s3'});const q=page.locator('#question');await scrollTo(page,q,'center');await click(page,q);await q.pressSequentially('什麼是資料庫管理系統？',{delay:220});await sleep(800);
 await click(page,page.getByRole('button',{name:'送出問題'}));ev('scene',{id:'s4'});
 await page.locator('.answer-bubble .citation').first().waitFor({timeout:60000});await sleep(800);
 const ans=page.locator('.answer-bubble').last();ev('scene',{id:'s5'});await scrollTo(page,ans,'center');await zoom(page,ans,1.45);await moveTo(page,ans.locator('p'));await sleep(1500);
 const c1=ans.locator('.citation').first();await moveTo(page,c1);await sleep(2500);await unzoom(page);
 ev('scene',{id:'s6'});await click(page,c1);await sleep(1500);
 const fr=page.locator('iframe');ev('scene',{id:'s7'});await scrollTo(page,fr,'center');await zoom(page,fr,1.35);await moveTo(page,fr);await sleep(6500);await unzoom(page);await sleep(1000);
 ev('end');
 rec.stdin.write('q');await new Promise(r=>rec.on('close',r));
 fs.writeFileSync('events.json',JSON.stringify(events,null,1));await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
