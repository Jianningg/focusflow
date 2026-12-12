import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Play,
  Check,
  BookOpen,
  Send,
  Sparkles,
  Clock,
  Settings,
  ChevronRight,
  Video,
  ExternalLink,
} from "lucide-react";
import { api } from "../api";
import { time, Pending, Alert, Empty } from "./shared";
import CourseManager from "./CourseManager";
import { modeBanner, citationLabel } from "../assistant-labels";
export default function CourseLearning({ id, user, onBack, onChanged }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(null),
    [messages, setMessages] = useState([]),
    [question, setQuestion] = useState(""),
    [asking, setAsking] = useState(false),
    [remaining, setRemaining] = useState(null),
    [mode, setMode] = useState("extractive"),
    [tab, setTab] = useState("learn"),
    [media, setMedia] = useState(""),
    [mediaError, setMediaError] = useState(""),
    [seek, setSeek] = useState(0),
    [position, setPosition] = useState(0),
    [lastCitation, setLastCitation] = useState(null),
    [conversationId, setConversationId] = useState(""),
    [conversations, setConversations] = useState([]);
  const player = useRef(null),
    lastSaved = useRef(0),
    endRef = useRef(null),
    youtube = useRef(null);
  const staff = user.role !== "student";
  async function refresh() {
    try {
      const d = await api("/courses/" + id);
      setData(d);
      setSelected(
        (s) => d.videos.find((v) => v._id === s?._id) || d.videos[0] || null,
      );
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    let active = true;
    api(`/courses/${id}/messages`)
      .then((d) => {
        if (active) {
          setMessages(d.messages || []);
          setConversations(d.conversations || []);
          setConversationId(d.conversations?.[0]?._id || "");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    let active = true,
      url;
    setMedia("");
    setMediaError("");
    setPosition(0);
    lastSaved.current = 0;
    if (!selected || selected.youtubeId) return;
    fetch(`/api/v1/videos/${selected._id}/media`, {
      headers: {
        Authorization: "Bearer " + sessionStorage.getItem("focusflow.token"),
      },
    })
      .then(async (r) => {
        if (!r.ok) {
          let d = await r.json().catch(() => ({}));
          throw Error(d.error || "此教材尚無可播放的影片");
        }
        return r.blob();
      })
      .then((b) => {
        url = URL.createObjectURL(b);
        if (active) setMedia(url);
        else URL.revokeObjectURL(url);
      })
      .catch((e) => {
        if (active) setMediaError(e.message);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selected?._id]);
  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [messages, asking]);
  useEffect(() => {
    if (player.current && media) player.current.currentTime = seek;
  }, [seek, media]);
  async function saveProgress(position) {
    if (!selected) return;
    try {
      const d = await api(`/videos/${selected._id}/progress`, {
        position,
      });
      setData((current) => ({
        ...current,
        progress: [
          ...(current?.progress || []).filter((p) => p.video !== selected._id),
          d.progress,
        ],
      }));
    } catch (e) {
      setError(e.message);
    }
  }
  function onTime() {
    const value = player.current.currentTime;
    setPosition(value);
    if (value - lastSaved.current >= 5) {
      lastSaved.current = value;
      saveProgress(value);
    }
  }
  function citation(c) {
    const video = data.videos.find(
      (v) => v._id === String(c.video?._id || c.video),
    );
    if (!video) {
      setError("來源影片目前無法使用");
      return;
    }
    setSelected(video);
    setSeek(Number(c.start) || 0);
    setPosition(Number(c.start) || 0);
    setLastCitation(c);
    if (player.current && video._id === selected?._id) {
      player.current.currentTime = Number(c.start) || 0;
      player.current.play().catch(() => {});
    }
    if (video.youtubeId && youtube.current)
      youtube.current.src = `https://www.youtube-nocookie.com/embed/${video.youtubeId}?start=${Math.floor(c.start)}&autoplay=1`;
    document.getElementById("course-player")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }
  const pendingQuestion = useRef(null);
  async function ask(e) {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setError("");
    setAsking(true);
    const fingerprint = JSON.stringify({
      question: question.trim(),
      mode,
      conversationId,
    });
    if (pendingQuestion.current?.fingerprint !== fingerprint)
      pendingQuestion.current = {
        fingerprint,
        requestId: crypto.randomUUID(),
      };
    try {
      const d = await api(`/courses/${id}/questions`, {
        question: question.trim(),
        requestId: pendingQuestion.current.requestId,
        mode,
        ...(conversationId
          ? {
              conversationId,
            }
          : {}),
      });
      pendingQuestion.current = null;
      setMessages((m) => [...m, d.message]);
      if (d.message.conversationId) {
        setConversationId(d.message.conversationId);
        setConversations((c) =>
          c.some((t) => t._id === d.message.conversationId)
            ? c
            : [
                {
                  _id: d.message.conversationId,
                  title: d.message.question,
                },
                ...c,
              ],
        );
      }
      setRemaining(d.remaining);
      setQuestion("");
    } catch (e) {
      if (e.status) pendingQuestion.current = null;
      setError(e.message);
    } finally {
      setAsking(false);
    }
  }
  if (!data) return error ? <Alert error={error} /> : <Pending />;
  const completed = (data.progress || []).filter((p) => p.completed).length;
  return (
    <>
      <button className="btn btn-quiet backlink" onClick={onBack}>
        <ArrowLeft size={15} className="icon" />
        返回課程
      </button>
      <div className="courseheading">
        <div>
          <div className="eyebrow">LEARN AT YOUR OWN PACE</div>
          <h1>{data.course.title}</h1>
          <p className="muted">{data.course.description}</p>
        </div>
        <span className="pill">
          {
            {
              published: "已發布",
              draft: "草稿",
              archived: "已封存",
            }[data.course.status]
          }
        </span>
      </div>
      <Alert error={error} />
      {staff && (
        <div className="course-tabs">
          <button
            className={"btn btn-quiet " + (tab === "learn" ? "selected" : "")}
            aria-pressed={tab === "learn"}
            onClick={() => setTab("learn")}
          >
            <Play size={15} className="icon" />
            課程預覽
          </button>
          <button
            className={"btn btn-quiet " + (tab === "manage" ? "selected" : "")}
            aria-pressed={tab === "manage"}
            onClick={() => setTab("manage")}
          >
            <Settings size={15} className="icon" />
            教材與名單管理
          </button>
        </div>
      )}
      {tab === "manage" ? (
        <CourseManager
          data={data}
          refresh={async () => {
            await refresh();
            onChanged();
          }}
        />
      ) : (
        <div className="learning-grid">
          <section className="lesson-column">
            <div className="ff-player-shell" id="course-player">
              {selected ? (
                <>
                  {selected.youtubeId ? (
                    <iframe
                      ref={youtube}
                      title={selected.title}
                      src={`https://www.youtube-nocookie.com/embed/${selected.youtubeId}?start=${Math.floor(seek)}`}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  ) : media ? (
                    <video
                      ref={player}
                      src={media}
                      controls
                      onTimeUpdate={onTime}
                      onPause={() => saveProgress(player.current.currentTime)}
                      onLoadedMetadata={() => {
                        player.current.currentTime = seek;
                      }}
                      aria-label={selected.title}
                    />
                  ) : (
                    <div className="ff-player-placeholder">
                      <Video size={36} className="icon" />
                      <b>
                        {mediaError ? "影片暫時無法播放" : "正在載入課程影片…"}
                      </b>
                      <span>{mediaError || "以安全連線取得授權教材"}</span>
                    </div>
                  )}
                  <div className="ff-player-caption">
                    <span>
                      <Play size={12} className="icon" />
                      {selected.title}
                    </span>
                    <span>
                      {time(position)} / {time(selected.duration)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="ff-player-placeholder">
                  <Video size={40} className="icon" />
                  <b>課程尚無影片</b>
                  <span>教師新增教材後即可開始學習。</span>
                </div>
              )}
            </div>
            {lastCitation && (
              <div className="seek-notice" role="status">
                <Check size={14} className="icon" />
                已跳至來源 {time(lastCitation.start)}{" "}
                <span>「{lastCitation.text}」</span>
              </div>
            )}
            <div className="playlist card app-panel">
              <div className="sectionheading">
                <h3>
                  <BookOpen size={17} className="icon" />
                  課程內容
                </h3>
                <span>
                  {completed} / {data.videos.length} 已完成
                </span>
              </div>
              {data.videos.length ? (
                <div>
                  {data.videos.map((v, i) => (
                    <button
                      className={
                        "btn btn-quiet " +
                        ("lesson-item " +
                          (selected?._id === v._id ? "selected" : ""))
                      }
                      key={v._id}
                      onClick={() => {
                        setSelected(v);
                        setSeek(0);
                        setLastCitation(null);
                      }}
                    >
                      <span className="lesson-number">
                        {(data.progress || []).find(
                          (p) => p.video === v._id && p.completed,
                        ) ? (
                          <Check size={16} className="icon" />
                        ) : (
                          String(i + 1).padStart(2, "0")
                        )}
                      </span>
                      <span>
                        <b>{v.title}</b>
                        <small>
                          {time(v.duration)} ·{" "}
                          {{
                            completed: "可供學習",
                            queued: "等待處理",
                            processing: "處理中",
                            failed: "處理失敗",
                          }[v.status] || v.status}
                        </small>
                      </span>
                      <Play size={15} className="icon" />
                    </button>
                  ))}
                </div>
              ) : (
                <Empty title="尚未加入教材" />
              )}
              <p className="microcopy">
                觀看達影片長度的 80% 後記為完成。YouTube 播放進度尚未同步。
              </p>
            </div>
            <div className="learning-note">
              <Clock size={18} className="icon" />
              <div>
                <b>讓學習跟著你的節奏</b>
                <p>
                  右側提問會搜尋本課程的實際逐字稿；點選時間來源，回到關鍵片段。
                </p>
              </div>
            </div>
          </section>
          <section className="chat-panel">
            <div className="chat-header">
              <span className="chat-icon">
                <Sparkles size={20} className="icon" />
              </span>
              <div>
                <h2>課程學習助教</h2>
                <p>每個線索，都回到教材本身。</p>
              </div>
              <i />
            </div>
            <div className="mode-banner">
              <span className="dot" />
              {modeBanner(mode).title} <span>{modeBanner(mode).note}</span>
            </div>
            <div className="conversation-bar">
              <select
                aria-label="對話記錄"
                value={conversationId}
                onChange={(e) => setConversationId(e.target.value)}
                className="select"
              >
                <option value="">新對話</option>
                {conversations.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  setConversationId("");
                  setQuestion("");
                }}
                className="btn btn-quiet"
              >
                ＋ 新對話
              </button>
            </div>
            <div className="messages" aria-live="polite">
              {!messages.filter(
                (m) => conversationId && m.conversationId === conversationId,
              ).length && (
                <div className="chat-welcome">
                  <div className="welcome-icon">
                    <Sparkles size={28} className="icon" />
                  </div>
                  <h3>從一個好問題開始。</h3>
                  <p>
                    搜尋本課程教材原文，搭配影片時間引用，找到理解的下一步。
                  </p>
                  <small>試著用完整概念提問，例如：</small>
                  <button
                    onClick={() => setQuestion("什麼是資料正規化？")}
                    className="btn btn-quiet"
                  >
                    什麼是資料正規化？
                    <ChevronRight size={14} className="icon" />
                  </button>
                </div>
              )}
              {messages
                .filter(
                  (m) => conversationId && m.conversationId === conversationId,
                )
                .map((m, i) => (
                  <div className="exchange" key={m._id || i}>
                    <div className="question-bubble">{m.question}</div>
                    <div className="answer-bubble">
                      <span className="answer-label">
                        <Sparkles size={13} className="icon" />
                        {m.mode === "extractive"
                          ? "教材原文檢索"
                          : m.retrieval === "semantic"
                            ? "課程回答・語意檢索"
                            : "課程回答"}
                        {m.cached && "・常見問題"}
                      </span>
                      <p>{m.answer}</p>
                      {m.citations?.map((c, j) => (
                        <button
                          key={j}
                          className="btn btn-quiet citation"
                          onClick={() => citation(c)}
                        >
                          <span className="ff-citation-num">
                            {citationLabel(j)}
                          </span>
                          <span className="ff-citation-time">
                            <Play size={12} className="icon" />
                            {time(c.start)}
                            {c.end ? `–${time(c.end)}` : ""}
                          </span>
                          <span>{c.title || "回到來源影片"}</span>
                          <ArrowLeft
                            className="icon ff-citation-arrow"
                            size={14}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              {asking && (
                <div className="answer-bubble muted">正在搜尋課程片段…</div>
              )}
              <div ref={endRef} />
            </div>
            <form className="composer" onSubmit={ask}>
              <label className="field sr-only" htmlFor="question">
                課程提問
              </label>
              <div className="question-input">
                <textarea
                  id="question"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  maxLength={50}
                  placeholder="有什麼想進一步理解的？"
                  rows={2}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      e.currentTarget.form.requestSubmit();
                    }
                  }}
                  className="input"
                />
                <button
                  className="btn btn-quiet send"
                  aria-label="送出問題"
                  disabled={asking || !question.trim()}
                >
                  <Send size={18} className="icon" />
                </button>
              </div>
              <div className="ff-composer-meta">
                <span>
                  {remaining !== null
                    ? `今日剩餘 ${remaining} 次`
                    : "每日最多 5 次提問"}
                </span>
                <span>{question.length} / 50</span>
              </div>
              <details className="mode-details">
                <summary>回答模式與服務說明</summary>
                <label className="field">
                  選擇回答模式
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="select"
                  >
                    <option value="extractive">課程片段檢索（原文）</option>
                    <option value="gemini">生成式 AI（需設定 Gemini）</option>
                  </select>
                </label>
                <p>
                  檢索模式只引用逐字稿原文。生成式服務未設定時，系統會顯示不可用，不會以檢索結果冒充
                  AI 回答。
                </p>
              </details>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
