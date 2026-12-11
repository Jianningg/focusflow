import CourseTools from "./CourseTools";
import React, { useState, useEffect } from "react";
import { Plus, Check, Users, Video, FileText, RefreshCw } from "lucide-react";
import { api } from "../api";
import { Alert, time, Empty, upload } from "./shared";
export default function CourseManager({ data, refresh }) {
  const id = data.course._id,
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false),
    [students, setStudents] = useState(null),
    [rosterError, setRosterError] = useState(""),
    [source, setSource] = useState("manual"),
    [importResult, IR] = useState(null);
  const loadStudents = async () => {
    setRosterError("");
    setStudents(null);
    try {
      const data = await api(`/courses/${id}/enrollments`);
      setStudents(data.students);
    } catch (error) {
      setRosterError(error.message);
      throw error;
    }
  };
  useEffect(() => {
    loadStudents().catch((e) => setError(e.message));
  }, [id]);
  // External transcription takes minutes; refresh while any video is pending.
  const pending = data.videos.some((v) =>
    ["queued", "processing"].includes(v.status),
  );
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => refresh().catch(() => {}), 15000);
    return () => clearInterval(timer);
  }, [pending, refresh]);
  async function run(fn, msg) {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await fn();
      setSuccess(msg);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const rows = (text) =>
    text
      .split("\n")
      .filter((l) => l.trim())
      .map((line, index) => {
        const match = line.match(
          /^\s*(\d+(?:\.\d+)?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*(.+)$/,
        );
        if (!match)
          throw Error(
            `逐字稿第 ${index + 1} 列格式不符，請使用：開始秒數 | 結束秒數 | 內容`,
          );
        return {
          start: Number(match[1]),
          end: Number(match[2]),
          text: match[3].trim(),
        };
      });
  return (
    <div className="management">
      <Alert error={error} success={success} />
      <section
        className="card setup-guide"
        aria-labelledby="course-setup-title"
      >
        <div className="card-header">
          <h2 className="card-title" id="course-setup-title">
            完成課程設定
          </h2>
          <p className="card-description">加入教材、指派學生，最後發布課程。</p>
        </div>
        <ol className="setup-steps">
          <li>
            <span className="badge">1</span>
            <b>加入教材</b>
            <span>
              {data.videos.length
                ? `已有 ${data.videos.length} 份教材`
                : "尚未加入教材"}
            </span>
          </li>
          <li>
            <span className="badge">2</span>
            <b>指派學生</b>
            <span>
              {rosterError
                ? "名單讀取失敗"
                : students === null
                  ? "正在讀取名單…"
                  : students.filter((student) => student.active).length
                    ? `已指派 ${students.filter((student) => student.active).length} 位學生`
                    : "尚未指派學生"}
            </span>
          </li>
          <li>
            <span className="badge">3</span>
            <b>發布課程</b>
            <span>
              {data.course.status === "published"
                ? "已發布"
                : data.course.status === "archived"
                  ? "已封存"
                  : "目前為草稿"}
            </span>
          </li>
        </ol>
      </section>
      <div className="manage-columns">
        <div>
          <form
            className="card app-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              run(() => api("/courses/" + id, f, "PATCH"), "課程設定已更新");
            }}
          >
            <h2>課程設定</h2>
            <label className="field">
              課程名稱
              <input
                name="title"
                defaultValue={data.course.title}
                required
                className="input"
              />
            </label>
            <label className="field">
              課程說明
              <textarea
                name="description"
                defaultValue={data.course.description}
                rows={3}
                className="input"
              />
            </label>
            <label className="field">
              發布狀態
              <select
                name="status"
                defaultValue={data.course.status}
                className="select"
              >
                <option value="draft">草稿</option>
                <option value="published">已發布</option>
                <option value="archived">已封存</option>
              </select>
            </label>
            <p className="microcopy">只有已發布課程會出現在學生的課程清單。</p>
            <button className="btn btn-primary primary" disabled={busy}>
              儲存設定
            </button>
          </form>
          <form
            className="card app-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = Object.fromEntries(new FormData(form));
              run(async () => {
                const segments = rows(f.transcript);
                if (!segments.length) throw Error("請至少輸入一個逐字稿片段");
                await api(`/courses/${id}/videos`, {
                  title: f.title,
                  duration: Number(f.duration),
                  ...(f.youtubeId
                    ? {
                        youtubeId: f.youtubeId,
                      }
                    : {}),
                  segments,
                });
                form.reset();
              }, "教材與逐字稿已加入");
            }}
          >
            <h2>
              <Video size={20} className="icon" />
              新增教材
            </h2>
            <p className="muted">
              人工逐字稿可以直接檢索，不會標記為語音辨識成果。
            </p>
            <label className="field">
              影片標題
              <input name="title" required maxLength={150} className="input" />
            </label>
            <div className="form-row">
              <label className="field">
                片長（秒）
                <input
                  name="duration"
                  type="number"
                  min={1}
                  max={86400}
                  required
                  className="input"
                />
              </label>
              <label className="field">
                YouTube 影片 ID（選填）
                <input
                  name="youtubeId"
                  placeholder="11 位影片 ID"
                  pattern="[a-zA-Z0-9_-]{11}"
                  className="input"
                />
              </label>
            </div>
            <label className="field">
              時間戳逐字稿
              <textarea
                name="transcript"
                rows={6}
                required
                placeholder={
                  "0 | 15 | 第一段逐字稿內容\n15 | 30 | 第二段逐字稿內容"
                }
                className="input"
              />
            </label>
            <p className="microcopy">
              每行一段：開始秒數 | 結束秒數 |
              原文。未提供影片來源時，教材可供檢索，無法播放影片。
            </p>
            <button className="btn btn-primary primary" disabled={busy}>
              <Plus size={16} className="icon" />
              加入教材
            </button>
          </form>
          <form
            className="card app-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = Object.fromEntries(new FormData(form));
              run(async () => {
                const youtubeId = youtubeIdFrom(f.youtube);
                if (!youtubeId) throw Error("請輸入 YouTube 網址或 11 位影片 ID");
                await api(`/courses/${id}/videos`, {
                  title: f.title,
                  youtubeId,
                  auto: true,
                });
                form.reset();
              }, "已排入語音辨識，完成後會通知修課學生");
            }}
          >
            <h2>
              <Video size={20} className="icon" />
              YouTube 自動逐字稿
            </h2>
            <p className="muted">
              系統自動產生含時間戳的逐字稿並建立語意檢索，通常需要數分鐘；時間點為估計值。
            </p>
            <label className="field">
              影片標題
              <input name="title" required maxLength={150} className="input" />
            </label>
            <label className="field">
              YouTube 網址或影片 ID
              <input
                name="youtube"
                required
                placeholder="https://www.youtube.com/watch?v=…"
                className="input"
              />
            </label>
            <button className="btn btn-primary primary" disabled={busy}>
              <Plus size={16} className="icon" />
              開始處理
            </button>
          </form>
          <VideoUpload id={id} run={run} busy={busy} />
          <CourseTools data={data} refresh={refresh} run={run} busy={busy} />
        </div>
        <div>
          <section className="card app-panel">
            <h2>
              <Users size={20} className="icon" />
              修課名單
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = Object.fromEntries(new FormData(form));
                run(async () => {
                  await api(`/courses/${id}/enrollments`, f);
                  await loadStudents();
                  form.reset();
                }, "學生已加入課程");
              }}
            >
              <label className="field">
                學生完整 Email
                <input
                  name="email"
                  type="email"
                  placeholder="student@example.com"
                  required
                  className="input"
                />
              </label>
              <button className="btn btn-primary primary" disabled={busy}>
                <Plus size={16} className="icon" />
                加入學生
              </button>
            </form>
            <details className="import-panel">
              <summary>以 CSV 批次加入學生</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const csv = new FormData(e.currentTarget).get("csv");
                  run(async () => {
                    IR(
                      await api(`/courses/${id}/enrollments/import`, {
                        csv,
                      }),
                    );
                    await loadStudents();
                  }, "CSV 匯入完成");
                }}
              >
                <label className="field">
                  CSV 內容（最多 200 列）
                  <textarea
                    name="csv"
                    rows={4}
                    required
                    placeholder={
                      "姓名,Email,學號\n陳同學,student@example.com,11460001"
                    }
                    className="input"
                  />
                </label>
                <button className="btn btn-quiet text-button" disabled={busy}>
                  檢查並匯入名單
                </button>
              </form>
              {importResult && (
                <div className="import-result">
                  <p>
                    新建帳號：{importResult.created} · 已加入：
                    {importResult.added}
                  </p>
                  {importResult.skipped?.map((r, i) => (
                    <p key={i}>
                      第 {r.row} 列：{r.reason}
                    </p>
                  ))}
                </div>
              )}
            </details>
            <div className="student-list">
              {rosterError ? (
                <div className="alert alert-danger" role="alert">
                  <div className="alert-body">
                    <p className="alert-title">名單讀取失敗</p>
                    <p className="alert-description">{rosterError}</p>
                  </div>
                  <button
                    className="btn"
                    type="button"
                    disabled={busy}
                    onClick={() => run(loadStudents)}
                  >
                    重新讀取名單
                  </button>
                </div>
              ) : students === null ? (
                <p role="status">正在讀取名單…</p>
              ) : students.length ? (
                students.map((s) => (
                  <div className="student-row" key={s.id}>
                    <span className="avatar">{s.name?.[0] || "學"}</span>
                    <div>
                      <b>{s.name}</b>
                      <small>{s.email}</small>
                    </div>
                    {s.active ? (
                      <button
                        className="btn btn-quiet danger-link"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api(
                              `/courses/${id}/enrollments/${s.id}`,
                              undefined,
                              "DELETE",
                            );
                            await loadStudents();
                          }, "修課資格已撤銷")
                        }
                      >
                        撤銷
                      </button>
                    ) : (
                      <span className="muted">已撤銷</span>
                    )}
                  </div>
                ))
              ) : (
                <p className="muted">尚未加入學生</p>
              )}
            </div>
          </section>
          <section className="card app-panel">
            <h2>
              <FileText size={20} className="icon" />
              教材處理狀態
            </h2>
            {data.videos.length ? (
              data.videos.map((v) => (
                <div className="processing-row" key={v._id}>
                  <div>
                    <b>{v.title}</b>
                    <small>
                      {time(v.duration)} ·{" "}
                      {v.transcriptSource === "manual"
                        ? "人工逐字稿"
                        : v.transcriptSource === "faster-whisper"
                          ? "語音辨識逐字稿"
                          : v.transcriptSource === "gemini-youtube"
                            ? "Gemini 自動逐字稿"
                            : "課程影片"}
                    </small>
                    {v.error && <p className="error">{v.error}</p>}
                    {v.status === "queued" && v.error && (
                      <small>影片 ID：{v._id}</small>
                    )}
                  </div>
                  <span className={"status " + v.status}>
                    {{
                      completed: "已完成",
                      failed: "失敗",
                      processing: "處理中",
                      queued: "等待處理",
                    }[v.status] || v.status}
                  </span>
                  {v.status === "failed" && (
                    <button
                      aria-label="重試處理"
                      onClick={() =>
                        run(
                          () => api(`/videos/${v._id}/retry`, {}),
                          "已重試處理",
                        )
                      }
                      className="btn btn-quiet"
                    >
                      <RefreshCw size={16} className="icon" />
                    </button>
                  )}
                </div>
              ))
            ) : (
              <Empty title="尚未加入教材" />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
function VideoUpload({ id, run, busy }) {
  return (
    <form
      className="card app-panel"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        run(async () => {
          await upload(`/courses/${id}/uploads`, new FormData(form));
          form.reset();
        }, "上傳已送出，請查看教材處理狀態");
      }}
    >
      <h2>本機影片上傳</h2>
      <label className="field">
        影片檔案（最多 10 檔，每檔 500 MB）
        <input
          name="videos"
          type="file"
          accept="video/mp4,video/webm"
          multiple
          required
          className="input"
        />
      </label>
      <p className="microcopy">
        需要後端語音辨識處理服務；若尚未設定，系統會明確回報不可用，上傳不代表已完成索引。
      </p>
      <button className="btn btn-primary primary" disabled={busy}>
        上傳並處理
      </button>
    </form>
  );
}
function youtubeIdFrom(value = "") {
  const text = value.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  return (
    text.match(
      /(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts)\/)([\w-]{11})(?![\w-])/,
    )?.[1] || ""
  );
}
