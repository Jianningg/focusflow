import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

// Actual React controls and application stylesheet; only course data is a fixture.
// No credentials, production requests or media generation are needed for this check.
const base=process.env.FOCUSFLOW_E2E_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1200,height:900},reducedMotion:'reduce'});
page.setDefaultTimeout(8000);
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message);});
const script={_id:'aaaaaaaaaaaaaaaaaaaaaaaa',topic:'核對來源原文',version:2,status:'approved',mode:'extractive',text:'教材原文',evidence:[{segment:'bbbbbbbbbbbbbbbbbbbbbbbb',video:'cccccccccccccccccccccccc',title:'來源教材',start:0,end:10,text:'教材原文'}]};
try{
 await page.addInitScript(()=>sessionStorage.setItem('focusflow.token','fixture-only'));
 await page.route('**/api/v1/**',r=>{
  const route=new URL(r.request().url()).pathname.replace('/api/v1','');
  const data=route==='/auth/me'?{user:{_id:'dddddddddddddddddddddddd',role:'teacher',name:'本機教師'}}:
   route==='/courses'?{courses:[{_id:'fixture',title:'本機核對教材',status:'published'}]}:
   route==='/shorts'?{shorts:[],nextCursor:null}:
   route==='/courses/fixture/hotspots'?{videos:[],candidates:[],totalQuestions:0}:
   route==='/courses/fixture/scripts'?{scripts:[script],shorts:[]}:
   route==='/dashboard'?{stats:{},counts:{unreadNotifications:0},recent:[]}:{};
  return r.fulfill({json:data});
 });
 await page.goto(base+'/#shorts');
 await page.getByRole('combobox',{name:/選擇課程/}).locator('option[value="fixture"]').waitFor({state:'attached'});
 await page.getByRole('combobox',{name:/選擇課程/}).selectOption('fixture');
 const rights=page.getByRole('checkbox',{name:'我有權使用教材並製作站內複習短片'});
 const disclosure=page.getByRole('checkbox',{name:'我已檢查原文引用與內容標示'});
 const render=page.getByRole('button',{name:'一鍵產生複習短片',exact:true});
 await rights.waitFor();assert.ok(await render.isDisabled());
 // A transient Canvas failure must recover when a different template is chosen.
 await page.evaluate(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...args){if(this.getAttribute('aria-label')==='短片樣式預覽'){HTMLCanvasElement.prototype.getContext=original;throw Error('暫時的預覽錯誤');}return original.apply(this,args);};});
 const template=page.getByRole('combobox',{name:/短片樣式/});
 await template.selectOption('classic');await page.getByText('預覽無法顯示：暫時的預覽錯誤',{exact:true}).waitFor();
 await template.selectOption('kinetic');const preview=page.getByLabel('短片樣式預覽');await preview.waitFor();
 assert.equal(await preview.evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]),255,'recovered preview must redraw without pressing play');
 await page.getByText('我有權使用教材並製作站內複習短片',{exact:true}).click();
 assert.ok(await rights.isChecked());assert.ok(await render.isDisabled());
 await disclosure.focus();await page.keyboard.press('Space');
 assert.ok(await disclosure.isChecked());assert.ok(await render.isEnabled());
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.render-controls input.checkbox:checked')).every(e=>getComputedStyle(e,'::after').opacity==='1'));
 const visibility=await rights.evaluate(e=>{
  const s=getComputedStyle(e),mark=getComputedStyle(e,'::after');
  const ctx=document.createElement('canvas').getContext('2d');
  function luminance(color){ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const values=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return values[0]*.2126+values[1]*.7152+values[2]*.0722;}
  const fill=luminance(s.backgroundColor),ink=luminance(mark.backgroundColor);
  return {checked:e.checked,padding:s.padding,width:parseFloat(s.width),height:parseFloat(s.height),fill:s.backgroundColor,mark:mark.backgroundColor,contrast:(Math.max(fill,ink)+.05)/(Math.min(fill,ink)+.05)};
 });
 assert.ok(visibility.contrast>=4.5,`checked mark must be visible: ${JSON.stringify(visibility)}`);
 assert.equal(visibility.padding,'0px','text-input padding must not enlarge checkboxes');
 assert.ok(visibility.width<=24&&visibility.height<=24);
 assert.match(await rights.evaluate(e=>getComputedStyle(e.closest('label')).display),/flex/,'checkbox and label must share a readable row');
 await mkdir('artifacts',{recursive:true});
 await page.locator('.render-controls').screenshot({path:'artifacts/checkbox-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.locator('.render-controls').screenshot({path:'artifacts/checkbox-mobile.png'});
 await rights.click();assert.ok(!await rights.isChecked());assert.ok(await render.isDisabled());
 assert.deepEqual(errors,[]);
 await writeFile('artifacts/checkbox-evidence.json',JSON.stringify({verifiedAt:new Date().toISOString(),scope:'local actual React/CSS with fixture course data; not live deployment',buildMode:process.env.FOCUSFLOW_E2E_BUILD||'development',checks:['visible checked mark with >=4.5 contrast','label click and keyboard Space toggle actual React state','both confirmations required to enable rendering','unchecking disables rendering','no text-input padding on checkboxes','390px layout','preview recovers after a transient canvas error'],visibility,pageErrors:errors},null,2)+'\n');
 console.log('PASS visible checkbox state, label/keyboard interaction and render-button gating, desktop and mobile');
}finally{await browser.close();}
