import React from "react";
import { Play, ArrowUpRight } from "lucide-react";
import { time } from "./shared";
import { citationLabel } from "../assistant-labels";
import { HighlightedSource, summarizeCitations } from "../source-cards";
import "./citation-card.css";

export default function CitationCard({ citation, index = 0, question, title, onSeek }) {
  const start = Math.max(0, Number(citation.start) || 0);
  const end = Number(citation.end);
  return (
    <article className="citation-card">
      <div className="citation-card-heading">
        <b>{citationLabel(index)} 教材來源</b>
        {index === 0 && <span className="citation-source-order">首筆來源</span>}
      </div>
      <button className="btn btn-quiet citation" onClick={() => onSeek(citation)}>
        <span className="ff-citation-time">
          <Play size={12} className="icon" />
          {time(start)}{Number.isFinite(end) && end > start ? `–${time(end)}` : ""}
        </span>
        <span className="citation-card-title">{title || citation.title || "來源影片"}</span>
        <ArrowUpRight size={14} className="icon" />
      </button>
      {citation.text ? (
        <blockquote><HighlightedSource text={citation.text} question={question} /></blockquote>
      ) : (
        <p className="microcopy">此筆引用未附原文，請回到影片查看。</p>
      )}
    </article>
  );
}

export function CitationSources({ citations = [], question, videos = [], onSeek }) {
  if (!citations.length) return null;
  const summary = summarizeCitations(citations);
  return (
    <div className="citation-sources">
      <p className="citation-summary">引用 {summary.videos} 部影片・{summary.citations} 個片段</p>
      {citations.map((citation, index) => {
        const videoId = String(citation.video?._id || citation.video || "");
        return <CitationCard key={index} citation={citation} index={index} question={question}
          title={videos.find((video) => String(video._id) === videoId)?.title} onSeek={onSeek} />;
      })}
    </div>
  );
}
