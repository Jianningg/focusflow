import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createReviewStoryboard, drawReviewFrame} from '../review-video';

export default function ReviewPreview({topic,evidence,courseTitle,template,busy}) {
 const canvas=useRef(null);
 const [position,setPosition]=useState(0),[playing,setPlaying]=useState(false),[error,setError]=useState('');
 const board=useMemo(()=>{
  try{return {value:createReviewStoryboard({topic,evidence,courseTitle,template})};}
  catch(e){return {error:e.message};}
 },[topic,evidence,courseTitle,template]);
 useEffect(()=>{setPlaying(false);setPosition(0);setError('');},[board]);
 useEffect(()=>{
  if(!board.value||!canvas.current)return;
  try{
   const ctx=canvas.current.getContext('2d');
   if(!ctx)throw Error('此瀏覽器無法顯示動畫預覽');
   drawReviewFrame(ctx,board.value,position);
   setError('');
  }catch(e){setPlaying(false);setError(e.message);}
 },[board,position]);
 useEffect(()=>{
  if(!playing||busy||!board.value)return;
  let frame,last=0;const started=performance.now(),from=position;
  const tick=now=>{
   const next=Math.min(board.value.duration,from+(now-started)/1000);
   if(now-last>=50||next===board.value.duration){setPosition(next);last=now;}
   if(next===board.value.duration){setPlaying(false);return;}
   frame=requestAnimationFrame(tick);
  };
  const pause=()=>{if(document.hidden)setPlaying(false);};
  document.addEventListener('visibilitychange',pause);frame=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',pause);};
  // Position is captured on play/resume; scrubbing pauses before moving it.
 },[playing,busy,board]);
 useEffect(()=>{if(busy)setPlaying(false);},[busy]);
 if(board.error)return <p className="alert alert-warning" role="alert">預覽無法顯示：{board.error}</p>;
 return <div className="review-preview">
  <canvas ref={canvas} width={720} height={1280} aria-label="短片樣式預覽"/>
  <div className="preview-controls">
   {error&&<p className="alert alert-warning" role="alert">預覽無法顯示：{error}</p>}
   <p>先看效果，再決定是否產生完整短片。</p>
   <button type="button" className="btn" disabled={busy} onClick={()=>{if(position>=30)setPosition(0);setPlaying(value=>!value);}}>{playing?'暫停動畫預覽':'播放動畫預覽'}</button>
   <label className="field">動畫預覽時間<input type="range" min="0" max="30" step="0.1" value={position} disabled={busy} aria-valuetext={`${position.toFixed(1)} 秒`} onChange={event=>{setPlaying(false);setPosition(Number(event.target.value));}}/></label>
   <output>{position.toFixed(1)} / 30 秒</output>
   <p className="microcopy">原文節錄、教材名稱與時間會保留在成品中。無旁白。</p>
  </div>
 </div>;
}
