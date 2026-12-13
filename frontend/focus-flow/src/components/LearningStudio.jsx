import React, {useEffect,useRef,useState} from 'react';
import {api} from '../api';
import {Alert,Empty,time} from './shared';
import {prepareNarration,renderReviewVideo,reviewVideoTitle} from '../review-video';
import {lectureFootageOpener} from '../lecture-footage';
import ShortMedia from './ShortMedia';
import ReviewPreview from './ReviewPreview';

const statuses={draft:'草稿',approved:'已核准',revision_requested:'要求修改',discarded:'已放棄',submitted:'待審核',published:'已發布',rejected:'已退回'};

export default function LearningStudio({courseId,courseTitle='',onSeek}){
 const [hotspots,setHotspots]=useState(null),[scripts,setScripts]=useState([]),[shorts,setShorts]=useState([]),[topic,setTopic]=useState(''),[questionId,setQuestionId]=useState(''),[mode,setMode]=useState('extractive'),[working,setWorking]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[progress,setProgress]=useState(0),[loadFailed,setLoadFailed]=useState(false),[showHidden,setShowHidden]=useState(false),[place,setPlace]=useState(''),[showRejected,setShowRejected]=useState(false),[showHiddenShorts,setShowHiddenShorts]=useState(false);
 const request=useRef(0),controller=useRef(null);
 async function load(){
  setLoadFailed(false);
  const turn=++request.current;
  try {
  const [heat,workspace]=await Promise.all([api(`/courses/${courseId}/hotspots`),api(`/courses/${courseId}/scripts`)]);
  if(turn===request.current){setHotspots(heat);setScripts(workspace.scripts);setShorts(workspace.shorts);}
  } catch(e) { if(turn===request.current)setLoadFailed(true);throw e; }
 }
 useEffect(()=>{setHotspots(null);setScripts([]);setShorts([]);setTopic('');setQuestionId('');setError('');setNotice('');load().catch(e=>setError(e.message));return()=>{request.current++;controller.current?.abort();};},[courseId]);
 async function run(fn,message,where=''){setPlace(where);setError('');setNotice('');setWorking('saving');try{await fn();await load();setNotice(message||'已更新');}catch(e){setError(e.message);}finally{setWorking('');}}
 async function render(script,template,narration=null){setPlace('');
  setError('');setNotice('');setWorking('rendering');setProgress(0);controller.current=new AbortController();
  try{
   const openFootage=template==='lecture'?lectureFootageOpener({videos:hotspots?.videos||[],token:sessionStorage.getItem('focusflow.token')}):null;
   const blob=await renderReviewVideo({topic:script.topic,evidence:script.evidence,courseTitle,template,lesson:script.lesson||null,narration:template==='lesson'?narration:null,openFootage,onProgress:p=>setProgress(Math.round(p*100)),signal:controller.current.signal});
   if(controller.current.signal.aborted)throw new DOMException('已取消','AbortError');
   setWorking('uploading');
   const form=new FormData();form.append('video',blob,blob.type.startsWith('video/mp4')?'review.mp4':'review.webm');form.append('version',String(script.version));form.append('title',reviewVideoTitle(script.topic));form.append('rightsConfirmed','true');form.append('disclosureConfirmed','true');
   const response=await fetch(`/api/v1/scripts/${script._id}/rendered-shorts`,{method:'POST',signal:controller.current.signal,headers:{Authorization:'Bearer '+sessionStorage.getItem('focusflow.token')},body:form});
   const result=await response.json();if(!response.ok)throw Error(result.error||'短片上傳失敗');
   await load();setNotice('短片已產生並送交審核，尚未公開給學生。');
  }catch(e){setError(e.name==='AbortError'?'已取消短片產生。':e.message);}finally{setWorking('');controller.current=null;}
 }
 function preview(video,segment){
  const source={video:video.id,start:segment.start,end:segment.end,text:segment.text,title:video.title};
  if(onSeek)onSeek(source);
  else{const url=new URL(location.href);url.search='';url.searchParams.set('video',video.id);url.searchParams.set('t',String(segment.start));url.hash=`course/${courseId}`;location.assign(url);}
 }
 return <section className="learning-studio" aria-label="學習熱點工作台">
  {place!=='create'&&<Alert error={error} success={notice}/>}
  <section className="card app-panel">
   <h2>學生提問熱點</h2>
   <p className="muted">依學生實際引用的教材片段統計；同一題重複引用同一片段只計一次。選擇色塊可回到教材。</p>
   {hotspots?<><p className="studio-stat">{hotspots.totalQuestions} 次提問</p>
    {hotspots.videos.length?hotspots.videos.map(video=><div className="heat-video" key={video.id}>
     <div className="sectionheading"><h3>{video.title}</h3><span>{video.questionCount} 次提問</span></div>
     <div className="heat-segments" aria-label={`${video.title}片段熱度`}>
      {video.segments.map(segment=><button type="button" className={`btn heat-segment ${segment.count?'has-questions':''}`} key={segment.id} style={{flexGrow:Math.max(1,segment.end-segment.start),backgroundColor:segment.count?`color-mix(in srgb, #94a3b8 ${Math.min(85,25+segment.count*12)}%, #f3f4f6)`:'#f3f4f6',color:'#111827'}} disabled={!!working} onClick={()=>preview(video,segment)} aria-label={`${time(segment.start)} ${segment.count} 次提問`} title={`${time(segment.start)}–${time(segment.end)} · ${segment.count} 次提問\n${segment.text}`}><span>{time(segment.start)}</span><b>{segment.count}</b></button>)}
     </div>
    </div>):<Empty title="尚無可統計教材"/>}
    <h3>常見問題候選</h3>
    {hotspots.candidates.length?hotspots.candidates.map(candidate=><div className="topic-candidate" key={candidate.questionId}><div><b>{candidate.question}</b><small>{candidate.count} 次提問 · {candidate.segmentIds.length} 個來源片段</small></div><button className="btn" disabled={!!working} onClick={()=>{setTopic(candidate.question);setQuestionId(candidate.questionId);setMode('lesson');setNotice('已選取實際學生問題，預設用 AI 教學影片；建立腳本時會凍結對應原文。');}}>使用此問題</button></div>):<p className="muted">學生提問並引用教材後，會在此出現候選主題。</p>}
   </>:loadFailed?<p>無法讀取工作台，請重新讀取。</p>:<p role="status">正在讀取學生提問…</p>}
   <button className="btn btn-quiet" disabled={!!working} onClick={()=>run(load,'已重新讀取提問熱點')}>重新讀取工作台</button>
  </section>
  <section className="card app-panel" aria-label="腳本工作區">
   <h2>常見問題變成複習短片</h2>
   <p>選取學生問題或輸入主題，核對凍結原文，再核准腳本及產生短片。</p>
   <form onSubmit={event=>{event.preventDefault();run(async()=>{await api(`/courses/${courseId}/scripts`,{topic,mode,...(questionId?{questionId}:{})});setTopic('');setQuestionId('');},'腳本已建立，請在下方核對來源。','create');}}>
    <label className="field">腳本主題<input className="input" value={topic} required maxLength={300} onChange={event=>{setTopic(event.target.value);setQuestionId('');}}/></label>
    <label className="field">腳本方式<select className="select" value={mode} onChange={event=>setMode(event.target.value)}><option value="lesson">AI 教學影片（Gemini 依老師原文寫迷你課）</option><option value="extractive">原文編排（不呼叫生成模型）</option><option value="gemini">Gemini 腳本（需已設定服務）</option></select></label>
    <button className="btn btn-primary" disabled={!!working}>{working&&place==='create'?'建立中…':'建立腳本'}</button>
    {working&&place==='create'&&<p className="microcopy" role="status">{mode==='extractive'?'正在整理原文…':'Gemini 正在依老師原文撰寫，通常需要 10～60 秒，請不要關閉頁面。'}</p>}
    {place==='create'&&<Alert error={error} success={notice}/>}
   </form>
   {scripts.filter(script=>!script.hidden).map(script=><ScriptPanel key={script._id} script={script} busy={!!working} run={run} onRender={render} courseTitle={courseTitle}/>)}
   {scripts.some(script=>script.hidden)&&<div className="hidden-scripts">
    <button type="button" className="btn btn-quiet" onClick={()=>setShowHidden(value=>!value)} aria-expanded={showHidden}>{showHidden?'收合':'顯示'}已收起的腳本（{scripts.filter(script=>script.hidden).length}）</button>
    {showHidden&&scripts.filter(script=>script.hidden).map(script=><div className="topic-candidate" key={script._id}><div><b>{script.topic}</b><small>{statuses[script.status]} · v{script.version}</small></div><button type="button" className="btn" disabled={!!working} onClick={()=>run(()=>api(`/scripts/${script._id}/hidden`,{hidden:false}),'腳本已放回工作區')}>放回工作區</button></div>)}
   </div>}
  </section>
  {working==='rendering'&&<div className="card app-panel" role="status"><b>正在產生真實短片，請保留此分頁於前景…</b><progress aria-label="短片產生進度" value={progress} max={100}/><p>{progress}% · 直式短片</p><button className="btn" onClick={()=>controller.current?.abort()}>取消產生</button></div>}
  {working==='uploading'&&<p role="status">短片已完成，正在保存並送審…</p>}
  <section className="card app-panel"><h2>成品預覽與審核</h2><p className="muted">只有「已發布」成品會出現在有效修課學生的短片牆。</p>
   {shorts.some(short=>short.status!=='rejected'&&!short.hidden)?shorts.filter(short=>short.status!=='rejected'&&!short.hidden).map(short=><ShortReview key={short._id} short={short} script={scripts.find(s=>s._id===short.script)} busy={!!working} run={run}/>):<Empty title="尚無短片成品">核准腳本後即可在瀏覽器產生可播放的原文複習短片。</Empty>}
   {shorts.some(short=>short.status==='rejected'&&!short.hidden)&&<div className="hidden-scripts">
    <button type="button" className="btn btn-quiet" onClick={()=>setShowRejected(value=>!value)} aria-expanded={showRejected}>{showRejected?'收合':'顯示'}已退回的短片（{shorts.filter(short=>short.status==='rejected'&&!short.hidden).length}）</button>
    {showRejected&&shorts.filter(short=>short.status==='rejected'&&!short.hidden).map(short=><ShortReview key={short._id} short={short} script={scripts.find(s=>s._id===short.script)} busy={!!working} run={run}/>)}
   </div>}
   {shorts.some(short=>short.hidden)&&<div className="hidden-scripts">
    <button type="button" className="btn btn-quiet" onClick={()=>setShowHiddenShorts(value=>!value)} aria-expanded={showHiddenShorts}>{showHiddenShorts?'收合':'顯示'}已收起的短片（{shorts.filter(short=>short.hidden).length}）</button>
    {showHiddenShorts&&shorts.filter(short=>short.hidden).map(short=><div className="topic-candidate" key={short._id}><div><b>{short.title}</b><small>{statuses[short.status]} · v{short.version}</small></div><button type="button" className="btn" disabled={!!working} onClick={()=>run(()=>api(`/shorts/${short._id}/hidden`,{hidden:false}),'短片已放回審核區')}>放回審核區</button></div>)}
   </div>}
  </section>
 </section>;
}

function ScriptPanel({script:s,busy,run,onRender,courseTitle}){
 const [version,setVersion]=useState(s.version),[note,setNote]=useState(''),[rights,setRights]=useState(false),[disclosure,setDisclosure]=useState(false),[template,setTemplate]=useState(s.mode==='lesson'&&s.lesson?'lesson':'lecture'),[narration,setNarration]=useState(null),[voiceState,setVoiceState]=useState('');
 useEffect(()=>{setVersion(s.version);setRights(false);setDisclosure(false);setNarration(null);setVoiceState('');},[s.version]);
 async function makeVoice(){
  setVoiceState('loading');
  try{
   const response=await fetch(`/api/v1/scripts/${s._id}/narration`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionStorage.getItem('focusflow.token')},body:JSON.stringify({version:s.version})});
   if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'AI 旁白產生失敗');}
   setNarration(await prepareNarration(await response.arrayBuffer(),s.topic,s.lesson));setVoiceState('');
  }catch(e){setVoiceState(e.message);}
 }
 const history=s.history?.length?s.history:[s];const selected=history.find(h=>h.version===Number(version))||s;
 return <article className="script-panel" aria-label={`腳本：${s.topic}`}>
  <div className="sectionheading"><h3>{s.topic}</h3><span className="script-heading-tools"><span className="badge">{statuses[s.status]} · v{s.version}</span><button type="button" className="btn btn-quiet script-hide" disabled={busy} aria-label={`收起腳本：${s.topic}`} title="從工作區收起（不會刪除，可再放回）" onClick={()=>run(()=>api(`/scripts/${s._id}/hidden`,{hidden:true}),'已收起；可在下方「已收起的腳本」放回')}>×</button></span></div>
  <p className="microcopy">{s.mode==='extractive'?'原文編排，未使用生成式 AI':s.mode==='lesson'?'AI 教學影片：Gemini 依老師原文寫成迷你課，請核對每一步的出處':'Gemini 腳本，請核對所有來源'} · 凍結 {s.evidence?.length||0} 個原文片段</p>
  <label className="field">腳本版本<select className="select" value={version} onChange={e=>setVersion(Number(e.target.value))}>{history.map(h=><option key={h.version} value={h.version}>v{h.version} · {statuses[h.status]||h.status}</option>)}</select></label>
  <pre className="script-text">{selected.text}</pre>
  <details><summary>核對凍結來源原文</summary>{(selected.evidence||[]).map((e,i)=><blockquote key={i}><b>[{i+1}] {e.title||'教材'} · {time(e.start)}–{time(e.end)}</b>{e.point&&<p><b>重點（AI 回答）：</b>{e.point}</p>}<p>{e.text}</p></blockquote>)}</details>
  <div className="studio-actions">
   <button className="btn" disabled={busy} onClick={()=>run(()=>navigator.clipboard.writeText(selected.text),'腳本已複製')}>複製完整腳本</button>
   {Number(version)!==s.version&&s.status!=='discarded'&&<button className="btn" disabled={busy} onClick={()=>run(()=>api(`/scripts/${s._id}/restore`,{version:s.version,restoreVersion:Number(version)}),'舊內容已還原為新的草稿版本')}>還原此版本為新草稿</button>}
   {s.status==='draft'&&<button className="btn btn-primary" disabled={busy} onClick={()=>run(()=>api(`/scripts/${s._id}`,{status:'approved',version:s.version},'PATCH'),'腳本已核准')}>核准腳本</button>}
  </div>
  {['draft','revision_requested'].includes(s.status)&&<>
   <label className="field">修改備註<textarea className="input" value={note} onChange={e=>setNote(e.target.value)} maxLength={3000}/></label>
   <div className="studio-actions">
    {s.status==='draft'?<button className="btn" disabled={busy||!note.trim()} onClick={()=>run(()=>api(`/scripts/${s._id}`,{status:'revision_requested',note,version:s.version},'PATCH'),'已記錄修改要求')}>要求修改</button>:<button className="btn" disabled={busy} onClick={()=>run(()=>api(`/scripts/${s._id}/revise`,{version:s.version}),'腳本已重新產生，請核對新版本')}>重新生成腳本</button>}
    <button className="btn btn-quiet" disabled={busy} onClick={()=>{if(confirm('放棄此主題？歷史版本仍會保留。'))run(()=>api(`/scripts/${s._id}/discard`,{version:s.version}),'主題已放棄');}}>放棄主題</button>
   </div>
  </>}
  {s.status==='approved'&&<div className="render-controls">
   {template==='lesson'?<>
    <p>產生 AI 教學影片：動畫圖解、字幕，每一步都標出老師原片的時間。可再加 AI 旁白。</p>
    <div className="studio-actions">
     {narration?<><span className="badge">已加入 AI 旁白</span><button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>setNarration(null)}>不要旁白</button></>
      :<button type="button" className="btn" disabled={busy||voiceState==='loading'} onClick={makeVoice}>{voiceState==='loading'?'正在產生 AI 旁白…':'加入 AI 旁白（Gemini 語音）'}</button>}
    </div>
    {voiceState&&voiceState!=='loading'&&<p className="alert alert-warning" role="alert">{voiceState}</p>}
    <p className="microcopy">旁白由 Gemini 語音念出字幕內容，每個腳本版本只呼叫一次。使用 Google 的免費額度，額度用完時會顯示提示，可先不加旁白。</p>
   </>:<p>產生 30 秒複習短片，保留教材原文與出處，沒有旁白；這個樣式不需 AI API 費。</p>}
   {template==='lecture'&&<p className="microcopy">「講課片段」會放入學生問到的那幾段講課畫面。YouTube 教材需在瀏覽器詢問時選擇分享「這個分頁」（建議電腦版 Chrome／Edge），只擷取影片區域，不會錄到其他畫面。</p>}
   <label className="field">短片樣式<select className="select" value={template} disabled={busy} onChange={e=>setTemplate(e.target.value)}>{s.mode==='lesson'&&s.lesson&&<option value="lesson">AI 教學影片（動畫圖解＋字幕）</option>}<option value="lecture">講課片段＋字幕（深色直式）</option><option value="kinetic">動態重點字卡＋圖示</option><option value="classic">簡潔原文卡片</option></select></label>
   <ReviewPreview topic={s.topic} evidence={s.evidence} courseTitle={courseTitle} template={template} lesson={s.lesson||null} narration={narration} busy={busy||voiceState==='loading'}/>
   <label className="check ff-checkbox-row"><input type="checkbox" className="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>我有權使用教材並製作站內複習短片</label>
   <label className="check ff-checkbox-row"><input type="checkbox" className="checkbox" checked={disclosure} onChange={e=>setDisclosure(e.target.checked)}/>我已檢查原文引用與內容標示</label>
   <button className="btn btn-primary" disabled={busy||!rights||!disclosure} onClick={()=>onRender(s,template,narration)}>{template==='lesson'?'一鍵產生 AI 教學影片':'一鍵產生複習短片'}</button>
   <details><summary>提交已在外部製作的 YouTube 成品</summary><form onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));run(()=>api(`/scripts/${s._id}/shorts`,{...f,externalProductionConfirmed:true,rightsConfirmed:true,disclosureConfirmed:true}),'外部成品已送審');}}>
    <label className="field">成品標題<input className="input" name="title" required maxLength={200}/></label><label className="field">YouTube 成品連結<input className="input" type="url" name="youtubeUrl" required/></label>
    <label className="check ff-checkbox-row"><input className="checkbox" type="checkbox" required/>我確認外部製作、素材權利與 AI 內容揭露</label><button className="btn" disabled={busy}>提交外部成品審核</button>
   </form></details>
  </div>}
 </article>;
}

function ShortReview({short:s,script,busy,run}){
 const [note,setNote]=useState(''),[checked,setChecked]=useState(false),[open,setOpen]=useState(['submitted','approved'].includes(s.status));
 const current=script?.status==='approved'&&script.version===s.scriptVersion;
 return <article className={`short-review${open?'':' is-folded'}`} aria-label={`短片審核：${s.title}`}>
  <div className="sectionheading"><h3>{s.title}</h3><span className="script-heading-tools"><span className="badge">{statuses[s.status]} · v{s.version}</span>
   <button type="button" className="btn btn-quiet" aria-expanded={open} aria-label={`${open?'收合':'展開'}短片：${s.title}`} onClick={()=>setOpen(value=>!value)}>{open?'收合':'展開'}</button>
   {!s.hidden&&<button type="button" className="btn btn-quiet script-hide" disabled={busy} aria-label={`收起短片：${s.title}`} title="從審核區收起（不會刪除；已發布的短片學生仍看得到）" onClick={()=>run(()=>api(`/shorts/${s._id}/hidden`,{hidden:true}),'已收起；可在下方「已收起的短片」放回')}>×</button>}
  </span></div>
  {open&&<>
  <ShortMedia short={s}/>
  <p className="microcopy">腳本版本 v{s.scriptVersion} · {s.mediaKind==='generated'?'站內原文複習短片':'外部 YouTube 成品'}</p>
  {!current&&s.status!=='rejected'&&<p className="alert alert-warning">腳本版本已變更，請重新核對並產生目前版本的成品。</p>}
  {s.status==='submitted'&&<><label className="check ff-checkbox-row"><input className="checkbox" type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>我已預覽成品並確認引用與權利</label><button className="btn btn-primary" disabled={busy||!current||!checked} onClick={()=>run(()=>api(`/shorts/${s._id}`,{status:'approved',version:s.version},'PATCH'),'短片已核准，尚未公開')}>核准短片</button></>}
  {s.status==='approved'&&<button className="btn btn-primary" disabled={busy||!current} onClick={()=>{if(confirm('確認將此成品公開給有效修課學生？'))run(()=>api(`/shorts/${s._id}`,{status:'published',version:s.version},'PATCH'),'短片已發布至學生短片牆');}}>發布到學生短片牆</button>}
  {['submitted','approved','published'].includes(s.status)&&<><label className="field">退回原因<input className="input" value={note} onChange={e=>setNote(e.target.value)} maxLength={3000}/></label><button className="btn btn-quiet" disabled={busy||!note.trim()} onClick={()=>run(()=>api(`/shorts/${s._id}`,{status:'rejected',note,version:s.version},'PATCH'),'短片已退回，學生無法再存取；已收到下方「已退回的短片」')}>退回短片</button></>}
  {s.status==='rejected'&&<p>退回備註：{s.note||'未填寫'}</p>}
  </>}
 </article>;
}
