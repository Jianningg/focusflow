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
    [students, setStudents] = useState([]),
    [source, setSource] = useState("manual"),
    [importResult, IR] = useState(null);
  const loadStudents = () =>
    api(`/courses/${id}/enrollments`).then((d) => setStudents(d.students));
  useEffect(() => {
    loadStudents().catch((e) => setError(e.message));
  }, [id]);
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
      <div className="manage-columns">
        <div>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              run(() => api("/courses/" + id, f, "PATCH"), "課程設定已更新");
            }}
          >
            <h2>課程設定</h2>
            <label>
              課程名稱
              <input name="title" defaultValue={data.course.title} required />
            </label>
            <label>
              課程說明
              <textarea
                name="description"
                defaultValue={data.course.description}
                rows={3}
              />
            </label>
            <label>
              發布狀態
              <select name="status" defaultValue={data.course.status}>
                <option value="draft">草稿</option>
                <option value="published">已發布</option>
                <option value="archived">已封存</option>
              </select>
            </label>
            <p className="microcopy">只有已發布課程會出現在學生的課程清單。</p>
            <button className="primary" disabled={busy}>
              儲存設定
            </button>
          </form>
          <form
            className="panel"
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
                  ...(f.youtubeId ? { youtubeId: f.youtubeId } : {}),
                  segments,
                });
                form.reset();
              }, "教材與逐字稿已加入");
            }}
          >
            <h2>
              <Video size={20} />
              新增教材
            </h2>
            <p className="muted">
              人工逐字稿可以直接檢索，不會標記為語音辨識成果。
            </p>
            <label>
              影片標題
              <input name="title" required maxLength={150} />
            </label>
            <div className="form-row">
              <label>
                片長（秒）
                <input
                  name="duration"
                  type="number"
                  min={1}
                  max={86400}
                  required
                />
              </label>
              <label>
                YouTube 影片 ID（選填）
                <input
                  name="youtubeId"
                  placeholder="11 位影片 ID"
                  pattern="[a-zA-Z0-9_-]{11}"
                />
              </label>
            </div>
            <label>
              時間戳逐字稿
              <textarea
                name="transcript"
                rows={6}
                required
                placeholder={
                  "0 | 15 | 第一段逐字稿內容\n15 | 30 | 第二段逐字稿內容"
                }
              />
            </label>
            <p className="microcopy">
              每行一段：開始秒數 | 結束秒數 |
              原文。未提供影片來源時，教材可供檢索，無法播放影片。
            </p>
            <button className="primary" disabled={busy}>
              <Plus size={16} />
              加入教材
            </button>
          </form>
          <VideoUpload id={id} run={run} busy={busy} />
          <CourseTools data={data} refresh={refresh} run={run} busy={busy} />
        </div>
        <div>
          <section className="panel">
            <h2>
              <Users size={20} />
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
              <label>
                學生完整 Email
                <input
                  name="email"
                  type="email"
                  placeholder="student@example.com"
                  required
                />
              </label>
              <button className="primary" disabled={busy}>
                <Plus size={16} />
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
                    IR(await api(`/courses/${id}/enrollments/import`, { csv }));
                    await loadStudents();
                  }, "CSV 匯入完成");
                }}
              >
                <label>
                  CSV 內容（最多 200 列）
                  <textarea
                    name="csv"
                    rows={4}
                    required
                    placeholder={
                      "姓名,Email,學號\n陳同學,student@example.com,11460001"
                    }
                  />
                </label>
                <button className="text-button" disabled={busy}>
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
              {students.length ? (
                students.map((s) => (
                  <div className="student-row" key={s.id}>
                    <span className="avatar">{s.name?.[0] || "學"}</span>
                    <div>
                      <b>{s.name}</b>
                      <small>{s.email}</small>
                    </div>
                    {s.active ? (
                      <button
                        className="danger-link"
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
          <section className="panel">
            <h2>
              <FileText size={20} />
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
                        : "課程影片"}
                    </small>
                    {v.error && <p className="error">{v.error}</p>}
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
                    >
                      <RefreshCw size={16} />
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
      className="panel"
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
      <label>
        影片檔案（最多 10 檔，每檔 500 MB）
        <input
          name="videos"
          type="file"
          accept="video/mp4,video/webm"
          multiple
          required
        />
      </label>
      <p className="microcopy">
        需要後端語音辨識處理服務；若尚未設定，系統會明確回報不可用，上傳不代表已完成索引。
      </p>
      <button className="primary" disabled={busy}>
        上傳並處理
      </button>
    </form>
  );
}
