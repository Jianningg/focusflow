import React,{useEffect,useState} from 'react';
import {api} from '../api';
import {Alert,Empty,Pending} from './shared';
import LearningStudio from './LearningStudio';
import ShortMedia from './ShortMedia';

export default function Shorts({courses,user}){
 const [items,setItems]=useState(null),[cursor,setCursor]=useState(null),[courseId,setCourseId]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(next=false){setError('');setBusy(true);try{const result=await api('/shorts'+(next&&cursor?'?cursor='+encodeURIComponent(cursor):''));setItems(old=>next?[...(old||[]),...result.shorts]:result.shorts);setCursor(result.nextCursor);}catch(e){setError(e.message);}finally{setBusy(false);}}
 useEffect(()=>{load();},[]);
 return <><div className="eyebrow">REVIEW WITH EVIDENCE</div><h1>精選短片</h1><Alert error={error}/>
  {items===null?error?<button className="btn" onClick={()=>load()}>重新讀取短片</button>:<Pending/>:items.length?<><div className="short-grid">{items.map(s=><article className="card app-panel" key={s._id}><h2>{s.title}</h2><ShortMedia short={s} label="複習短片" autoload={false}/><p className="microcopy">{s.mediaKind==='generated'?'教材原文字幕複習短片':'教師核准的 YouTube 成品'}</p></article>)}</div>{cursor&&<button className="btn" disabled={busy} onClick={()=>load(true)}>載入更多</button>}</>:<Empty title="還沒有發布的短片">教師審核並發布的短片將顯示於此。</Empty>}
  {user.role!=='student'&&<section className="studio-selector"><h2>教師學習工作台</h2><label className="field">選擇課程<select className="select" value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="">請選擇課程</option>{courses.map(c=><option value={c._id} key={c._id}>{c.title}</option>)}</select></label>{courseId&&<LearningStudio key={courseId} courseId={courseId} courseTitle={courses.find(c=>c._id===courseId)?.title}/>}</section>}
 </>;
}
