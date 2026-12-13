import React, {useEffect, useState} from 'react';

export default function ShortMedia({short, label='短片預覽', autoload=true}) {
 const [requested,setRequested]=useState(autoload);
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[attempt,retry]=useState(0);
 useEffect(()=>{
  if(short.youtubeId||!requested)return;
  const controller=new AbortController();let objectUrl='';
  setUrl('');setError('');
  fetch(`/api/v1/shorts/${encodeURIComponent(short._id)}/media`,{headers:{Authorization:'Bearer '+sessionStorage.getItem('focusflow.token')},signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error('短片讀取失敗，請確認發布狀態與修課資格。');return response.blob();})
   .then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[short._id,short.version,short.youtubeId,attempt,requested]);
 if(short.youtubeId)return <iframe title={`${label}：${short.title}`} src={`https://www.youtube-nocookie.com/embed/${short.youtubeId}`} allowFullScreen/>;
 if(!requested)return <button className="btn" onClick={()=>setRequested(true)}>載入{label}：{short.title}</button>;
 return <div className="review-media">
  {error?<div className="alert alert-danger" role="alert">{error}<button className="btn" onClick={()=>retry(n=>n+1)}>重試短片</button></div>:url?<>
   <video aria-label={`${label}：${short.title}`} src={url} controls playsInline preload="metadata"/>
   <a className="btn btn-quiet" href={url} download={`${short.title}.${short.mime==='video/mp4'?'mp4':'webm'}`}>下載短片</a>
  </>:<p role="status">正在讀取授權短片…</p>}
 </div>;
}
