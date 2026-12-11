import React, { useState, useEffect } from "react";
import { api } from "../api";
import { Alert } from "./shared";
export default function CourseTools({ data, refresh, run, busy }) {
  const id = data.course._id,
    [batches, B] = useState([]),
    [videos, V] = useState([]),
    [error, E] = useState("");
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const result = await api(`/courses/${id}/batches`);
        if (alive) B(result.batches || []);
      } catch (e) {
        if (alive) E(e.message);
      }
    };
    load();
    const timer = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { courses } = await api("/courses");
        const result = await Promise.all(
          courses
            .filter((c) => c._id !== id)
            .map(async (c) => {
              const d = await api("/courses/" + c._id);
              return d.videos.map((v) => ({
                ...v,
                courseTitle: c.title,
              }));
            }),
        );
        if (alive)
          V([
            ...new Map(
              result
                .flat()
                .filter((v) => !data.videos.some((x) => x._id === v._id))
                .map((v) => [v._id, v]),
            ).values(),
          ]);
      } catch (e) {
        if (alive) E(e.message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, data.videos.length]);
  return (
    <section className="card app-panel">
      <h2>教材工具與處理批次</h2>
      <Alert error={error} />
      <p className="microcopy">
        重新整理後仍可追蹤目前批次；每 3 秒更新。失敗影片可在教材狀態中重試。
      </p>
      {batches.map((item) => {
        const b = item.batch || item;
        return (
          <div className="processing-row" key={b._id}>
            <b>{(item.videos || []).length || b.videos?.length || 0} 支影片</b>
            <span>{b.status || "查看教材處理狀態"}</span>
          </div>
        );
      })}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const video = new FormData(e.currentTarget).get("video");
          run(
            () => api(`/courses/${id}/videos/${video}/mount`, {}),
            "已掛載教材",
          );
        }}
      >
        <label className="field">
          掛載其他課程的教材
          <select name="video" required className="select">
            <option value="">選擇既有教材</option>
            {videos.map((v) => (
              <option key={v._id} value={v._id}>
                {v.courseTitle} · {v.title}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={busy || !videos.length}
          className="btn btn-quiet text-button"
        >
          加入此課程
        </button>
      </form>
      {data.videos.map((v) => (
        <div className="processing-row" key={v._id}>
          <span>{v.title}</span>
          {v.course !== id ? (
            <button
              className="btn btn-quiet text-button"
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    api(
                      `/courses/${id}/videos/${v._id}/mount`,
                      undefined,
                      "DELETE",
                    ),
                  "已解除掛載，來源影片仍保留",
                )
              }
            >
              解除掛載
            </button>
          ) : (
            <button
              className="btn btn-quiet danger-link"
              disabled={busy || ["queued", "processing"].includes(v.status)}
              onClick={() => {
                if (
                  confirm(
                    "永久刪除這支影片與可搜尋片段？所有掛載課程都會失去此影片。",
                  )
                )
                  run(
                    () => api(`/videos/${v._id}`, undefined, "DELETE"),
                    "影片已刪除",
                  );
              }}
            >
              刪除影片
            </button>
          )}
        </div>
      ))}
      <button
        className="btn btn-quiet text-button"
        disabled={busy}
        onClick={() =>
          run(() => api(`/courses/${id}/faq/clear`, {}), "已清除常見問題快取")
        }
      >
        清除本課程 FAQ 快取
      </button>
    </section>
  );
}
