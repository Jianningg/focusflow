import React, { useState, useEffect } from "react";
import {
  Bell,
  Check,
  Plus,
  Shield,
  ExternalLink,
  Clapperboard,
  UserRound,
} from "lucide-react";
import { api } from "../api";
import { Pending, Alert, Empty, upload } from "./shared";
import useAction from "./useAction";
import { lineQrImage } from "../source-cards";
export function Profile({ user, onUser }) {
  const a = useAction(),
    [avatar, A] = useState("");
  useEffect(() => {
    let u,
      active = true;
    fetch("/api/v1/profile/avatar", {
      headers: {
        Authorization: "Bearer " + sessionStorage.getItem("focusflow.token"),
      },
    })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (b) {
          u = URL.createObjectURL(b);
          if (active) A(u);
          else URL.revokeObjectURL(u);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, []);
  return (
    <>
      <div className="eyebrow">MAKE IT YOURS</div>
      <h1>個人資料</h1>
      <Alert {...a} />
      <div className="manage-columns">
        <form
          className="card app-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            a.run(
              async () => onUser((await api("/auth/me", f, "PATCH")).user),
              "個人資料已更新",
            );
          }}
        >
          <h2>基本資料</h2>
          <div className="profile-identity">
            {avatar ? (
              <img className="profile-avatar" src={avatar} alt="個人頭像" />
            ) : (
              <div className="profile-avatar">{user.name?.[0]}</div>
            )}
            <div>
              <b>{user.name}</b>
              <p className="muted">{user.email}</p>
            </div>
          </div>
          <label className="field">
            顯示名稱
            <input
              name="name"
              defaultValue={user.name}
              required
              maxLength={80}
              className="input"
            />
          </label>
          <button className="btn btn-primary primary" disabled={a.busy}>
            儲存姓名
          </button>
        </form>
        <form
          className="card app-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            a.run(async () => {
              await upload("/profile/avatar", new FormData(form), "PUT");
              location.reload();
            }, "頭像已更新");
          }}
        >
          <h2>個人頭像</h2>
          <label className="field">
            PNG、JPEG 或 WebP（最多 1 MiB）
            <input
              name="avatar"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required
              className="input"
            />
          </label>
          <button className="btn btn-primary primary" disabled={a.busy}>
            上傳頭像
          </button>
        </form>
        <form
          className="card app-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = Object.fromEntries(new FormData(form));
            a.run(async () => {
              onUser((await api("/auth/me", f, "PATCH")).user);
              form.reset();
            }, "密碼已更新");
          }}
        >
          <h2>變更密碼</h2>
          <label className="field">
            目前密碼
            <input
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
              className="input"
            />
          </label>
          <label className="field">
            新密碼
            <input
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              className="input"
            />
          </label>
          <button className="btn btn-primary primary" disabled={a.busy}>
            更新密碼
          </button>
        </form>
        <form
          className="card app-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            a.run(
              async () =>
                onUser((await api("/profile/email", f, "PATCH")).user),
              "Email 已更新",
            );
          }}
        >
          <h2>變更電子郵件</h2>
          <label className="field">
            新 Email
            <input type="email" name="email" required className="input" />
          </label>
          <label className="field">
            目前密碼
            <input
              type="password"
              name="currentPassword"
              required
              autoComplete="current-password"
              className="input"
            />
          </label>
          <button className="btn btn-primary primary" disabled={a.busy}>
            更新 Email
          </button>
        </form>
        <LineBinding />
      </div>
    </>
  );
}
function LineBinding() {
  const a = useAction(),
    [state, S] = useState(null),
    [code, C] = useState(null);
  const load = () => api("/integrations/line").then(S);
  const qrImage = lineQrImage(code?.qrSvg);
  useEffect(() => {
    load().catch((e) => a.run(() => Promise.reject(e)));
  }, []);
  return (
    <section className="card app-panel">
      <h2>LINE 學習助教</h2>
      <Alert {...a} />
      {state ? (
        <>
          <p className="microcopy">
            {state.configured
              ? state.bound
                ? "LINE 已綁定，可接續課程提問。"
                : "綁定 LINE 後可使用課程學習助教。"
              : "LINE 官方帳號尚未設定。請使用站內課程問答。"}
          </p>
          {state.bound ? (
            <button
              className="btn btn-quiet text-button"
              onClick={() =>
                a.run(async () => {
                  await api("/integrations/line", undefined, "DELETE");
                  C(null);
                  await load();
                }, "已解除 LINE 綁定")
              }
            >
              解除綁定
            </button>
          ) : (
            <button
              className="btn btn-primary primary"
              disabled={!state.configured || a.busy}
              onClick={() =>
                a.run(async () => C(await api("/integrations/line/code", {})))
              }
            >
              產生一次性綁定碼
            </button>
          )}
          {code && (
            <div className="notice line-binding-result">
              <div>
                {qrImage && <img src={qrImage} alt="開啟 LINE 官方帳號綁定的 QR Code" width="192" height="192" />}
                <div className="microcopy">一次性綁定碼</div>
                <b className="line-binding-code">{code.code}</b>
                <p>{code.instructions}</p>
                {!code.automatic && <p className="microcopy">加入好友不會自動綁定，請手動傳送上方綁定碼。</p>}
                {code.bindingUrl && <p><a className="text-button" href={code.bindingUrl} target="_blank" rel="noreferrer">開啟 LINE 進行綁定 ↗</a></p>}
                {!qrImage && <p className="microcopy">QR Code 暫時無法使用，請依文字指示操作。</p>}
                <small>有效至 {new Date(code.expiresAt).toLocaleString("zh-TW")}</small>
                <p className="microcopy">在 LINE 傳送後，可重新整理綁定狀態。</p>
                <button className="btn btn-quiet text-button" disabled={a.busy} onClick={() => a.run(async () => { const next = await api("/integrations/line"); S(next); if (next.bound) C(null); })}>重新整理綁定狀態</button>
              </div>
            </div>
          )}
          {state.officialAccountUrl && (
            <a
              className="text-button"
              href={state.officialAccountUrl}
              target="_blank"
              rel="noreferrer"
            >
              開啟 LINE 官方帳號 ↗
            </a>
          )}
        </>
      ) : (
        <Pending />
      )}
    </section>
  );
}
export function Notifications() {
  const [data, D] = useState(null),
    a = useAction();
  const load = () => api("/notifications").then(D);
  useEffect(() => {
    load().catch((e) => a.run(() => Promise.reject(e)));
  }, []);
  return (
    <>
      <div className="eyebrow">STAY IN THE LOOP</div>
      <div className="sectionheading">
        <h1>通知中心</h1>
        <button
          onClick={() =>
            a.run(async () => {
              await api("/notifications/read-all", {});
              await load();
            }, "已全部標記為已讀")
          }
          className="btn btn-quiet"
        >
          全部標為已讀
          <Check size={16} className="icon" />
        </button>
      </div>
      <Alert {...a} />
      {data ? (
        data.notifications.length ? (
          <div className="notification-list">
            {data.notifications.map((n) => (
              <button
                className={
                  "btn btn-quiet " +
                  ("notification " + (!n.read ? "unread" : ""))
                }
                key={n._id}
                onClick={() =>
                  a.run(async () => {
                    await api(
                      "/notifications/" + n._id,
                      {
                        read: !n.read,
                      },
                      "PATCH",
                    );
                    await load();
                  })
                }
              >
                <span className="notification-icon">
                  <Bell size={20} className="icon" />
                </span>
                <div>
                  <h3>{n.title}</h3>
                  <small>{new Date(n.createdAt).toLocaleString("zh-TW")}</small>
                </div>
                <span className="pill">{n.read ? "已讀" : "未讀"}</span>
              </button>
            ))}
          </div>
        ) : (
          <Empty title="目前沒有新通知">與課程有關的消息將會顯示在這裡。</Empty>
        )
      ) : (
        <Pending />
      )}
    </>
  );
}
export function Feedback({ admin }) {
  const a = useAction(),
    [list, L] = useState([]);
  const load = () => api("/feedback").then((d) => L(d.feedback));
  useEffect(() => {
    load().catch((e) => a.run(() => Promise.reject(e)));
  }, []);
  return (
    <>
      <div className="eyebrow">HELP US IMPROVE</div>
      <h1>{admin ? "問題回報管理" : "問題回報"}</h1>
      <Alert {...a} />
      <div className="manage-columns">
        <form
          className="card app-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            a.run(async () => {
              await upload("/feedback", new FormData(form));
              form.reset();
              await load();
            }, "回報已送出，謝謝你的協助");
          }}
        >
          <h2>告訴我們遇到的問題</h2>
          <div className="form-row">
            <label className="field">
              問題分類
              <select name="category" className="select">
                <option value="account">帳號與登入</option>
                <option value="course">課程教材</option>
                <option value="qa">課程問答</option>
                <option value="other">其他</option>
              </select>
            </label>
            <label className="field">
              嚴重程度
              <select name="severity" className="select">
                <option value="low">輕微</option>
                <option value="medium">一般</option>
                <option value="high">嚴重</option>
              </select>
            </label>
          </div>
          <label className="field">
            問題說明
            <textarea
              name="description"
              rows={6}
              required
              maxLength={5000}
              placeholder="請描述發生的步驟、預期結果與實際情形。"
              className="input"
            />
          </label>
          <label className="field">
            截圖（最多三張，每張 10 MiB）
            <input
              name="screenshots"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="input"
            />
          </label>
          <button className="btn btn-primary primary" disabled={a.busy}>
            送出回報
          </button>
        </form>
        <section className="card app-panel">
          <h2>{admin ? "所有回報" : "我的回報"}</h2>
          {list.length ? (
            list.map((f) => (
              <FeedbackItem
                key={f._id}
                f={f}
                admin={admin}
                run={a.run}
                load={load}
              />
            ))
          ) : (
            <p className="muted">目前沒有回報。</p>
          )}
        </section>
      </div>
    </>
  );
}
function FeedbackItem({ f, admin, run, load }) {
  return (
    <div className="feedback-item">
      <div className="sectionheading">
        <span className="pill">
          {{
            pending: "待處理",
            processing: "處理中",
            resolved: "已解決",
          }[f.status] || f.status}
        </span>
        <small className="muted">
          {new Date(f.createdAt).toLocaleDateString("zh-TW")}
        </small>
      </div>
      <p>{f.description}</p>
      <small>
        {f.category} · {f.severity}
        {f.note && ` · ${f.note}`}
      </small>
      {admin && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const d = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("/admin/feedback/" + f._id, d, "PATCH");
              await load();
            }, "處理狀態已更新");
          }}
        >
          <select name="status" defaultValue={f.status} className="select">
            <option value="pending">待處理</option>
            <option value="processing">處理中</option>
            <option value="resolved">已解決</option>
          </select>
          <input
            aria-label="處理備註"
            name="note"
            defaultValue={f.note}
            placeholder="處理備註"
            className="input"
          />
          <button className="btn btn-quiet text-button">更新狀態</button>
        </form>
      )}
    </div>
  );
}
export function Shorts({ courses, user }) {
  const a = useAction(),
    [shorts, S] = useState(null),
    [cursor, C] = useState(null),
    [courseId, CI] = useState(""),
    [scripts, SC] = useState([]);
  const load = async (next = false) => {
    const d = await api(
      "/shorts" +
        (next && cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
    );
    S((p) => (next ? [...p, ...d.shorts] : d.shorts));
    C(d.nextCursor);
  };
  useEffect(() => {
    load().catch((e) => a.run(() => Promise.reject(e)));
  }, []);
  useEffect(() => {
    if (courseId)
      api("/courses/" + courseId + "/scripts")
        .then((d) => SC(d.scripts))
        .catch((e) => a.run(() => Promise.reject(e)));
  }, [courseId]);
  return (
    <>
      <div className="eyebrow">SMALL MOMENTS, BIG IDEAS</div>
      <h1>精選短片</h1>
      <Alert {...a} />
      {shorts ? (
        shorts.length ? (
          <>
            <div className="short-grid">
              {shorts.map((s) => (
                <article className="short-card" key={s._id}>
                  <iframe
                    title={s.title}
                    src={`https://www.youtube-nocookie.com/embed/${s.youtubeId}`}
                    allowFullScreen
                  />
                  <h3>{s.title}</h3>
                </article>
              ))}
            </div>
            {cursor && (
              <button
                className="btn btn-primary primary"
                onClick={() => a.run(() => load(true))}
              >
                載入更多
              </button>
            )}
          </>
        ) : (
          <Empty title="還沒有發布的短片">
            教師審核並發布的短片將顯示於此。
          </Empty>
        )
      ) : (
        <Pending />
      )}
      {user.role !== "student" && (
        <section className="card app-panel wide">
          <h2>短片腳本工作區</h2>
          <label className="field">
            選擇課程
            <select
              value={courseId}
              onChange={(e) => CI(e.target.value)}
              className="select"
            >
              <option value="">請選擇課程</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          {courseId && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = Object.fromEntries(new FormData(e.currentTarget));
                  a.run(async () => {
                    await api("/courses/" + courseId + "/scripts", f);
                    SC(
                      (await api("/courses/" + courseId + "/scripts")).scripts,
                    );
                  }, "腳本已產生");
                }}
              >
                <label className="field">
                  腳本主題
                  <input
                    name="topic"
                    required
                    maxLength={100}
                    className="input"
                  />
                </label>
                <p className="microcopy">
                  需設定生成式 AI
                  服務。系統不提供自動剪輯，成品須由教師另行製作。
                </p>
                <button className="btn btn-primary primary" disabled={a.busy}>
                  依教材產生腳本
                </button>
              </form>
              {scripts.map((s) => (
                <ScriptItem
                  key={s._id}
                  script={s}
                  run={a.run}
                  reload={async () =>
                    SC((await api("/courses/" + courseId + "/scripts")).scripts)
                  }
                />
              ))}
            </>
          )}
        </section>
      )}
    </>
  );
}
function ScriptItem({ script: s, run, reload }) {
  return (
    <details className="script-item">
      <summary>
        {s.topic || s.title || "課程短片腳本"} · {s.status}
      </summary>
      <pre>{s.content || s.script || s.text}</pre>
      <button
        className="btn btn-quiet text-button"
        onClick={() =>
          run(async () => {
            await api(
              "/scripts/" + s._id,
              {
                status: "approved",
                version: s.version,
              },
              "PATCH",
            );
            await reload();
          }, "腳本已核准")
        }
      >
        核准此版本
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          run(
            () =>
              api("/scripts/" + s._id + "/shorts", {
                ...f,
                externalProductionConfirmed: true,
                rightsConfirmed: true,
                disclosureConfirmed: true,
              }),
            "成品已送審",
          );
        }}
      >
        <label className="field">
          成品標題
          <input name="title" required className="input" />
        </label>
        <label className="field">
          YouTube 成品連結
          <input name="youtubeUrl" type="url" required className="input" />
        </label>
        <label className="check ff-checkbox-row">
          <input type="checkbox" required className="checkbox" />
          我確認此成品已另行製作，擁有使用權利並已完成必要揭露。
        </label>
        <button className="btn btn-primary primary">提交成品審核</button>
      </form>
    </details>
  );
}
