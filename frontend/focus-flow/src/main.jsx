import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  LayoutDashboard,
  Play,
  Sparkles,
  Shield,
  LogOut,
  GraduationCap,
  Check,
  Plus,
  Search,
  LoaderCircle,
} from "lucide-react";
import { api } from "./api";
import "./style.css";
import { canEnter } from "./entry.js";
function App() {
  const [user, U] = useState(null),
    [loading, L] = useState(!!sessionStorage.getItem("focusflow.token")),
    [error, E] = useState(""),
    [register, R] = useState(false),
    [role, Role] = useState(
      location.pathname === "/admin" ? "admin" : "student",
    ),
    [page, P] = useState("overview"),
    [courses, C] = useState([]),
    [course, V] = useState(null),
    [busy, B] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem("focusflow.token"))
      api("/auth/me")
        .then((d) => U(d.user))
        .catch((e) => E(e.message))
        .finally(() => L(false));
  }, []);
  useEffect(() => {
    if (user && canEnter(location.pathname,user)) refresh();
  }, [user]);
  async function refresh() {
    try {
      C((await api("/courses")).courses);
    } catch (e) {
      E(e.message);
    }
  }
  async function login(e) {
    e.preventDefault();
    E("");
    B(true);
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      const d = await api(register ? "/auth/register" : "/auth/login", {
        ...f,
        role,
      });
      sessionStorage.setItem("focusflow.token", d.token);
      U(d.user);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function open(c) {
    E("");
    try {
      V(await api("/courses/" + c._id));
      P("course");
    } catch (e) {
      E(e.message);
    }
  }
  async function create(e) {
    e.preventDefault();
    B(true);
    try {
      await api("/courses", Object.fromEntries(new FormData(e.currentTarget)));
      await refresh();
      P("courses");
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const staff = user?.role !== "student";
  if (user && !canEnter(location.pathname,user)) return <main className="loading"><Shield/><h1>無管理員存取權限</h1><p>你的登入仍有效，請返回一般入口。</p><a href="/">返回學習空間</a></main>;
  if (loading)
    return (
      <div className="loading">
        <LoaderCircle /> 正在恢復登入狀態…
      </div>
    );
  if (!user)
    return (
      <main className="auth">
        <section className="story">
          <a className="brand" href="/">
            <span className="brandmark">
              <Sparkles size={23} />
            </span>
            focusflow<span className="ai">AI</span>
          </a>
          <div className="hero">
            <div className="eyebrow">LESS SEARCHING. MORE UNDERSTANDING.</div>
            <h1>
              把疑問留給 AI，
              <br />
              把時間留給<span>理解。</span>
            </h1>
            <p>
              讓每一堂課，都有專屬學習助教。
              <br />
              從一個問題開始，找到影片裡真正需要的答案。
            </p>
            <div className="illustration">
              <div className="video-mini">
                <div className="play">
                  <Play fill="currentColor" />
                </div>
                <div>
                  <small>YOUR NEXT LEARNING MOMENT</small>
                  <h3>知識，不必從頭找起。</h3>
                  <div className="timeline">
                    <i />
                  </div>
                  <span>
                    02:18 <span className="muted">/ 12:40</span>
                  </span>
                </div>
              </div>
              <div className="answer-mini">
                <span className="icon">
                  <Sparkles size={18} />
                </span>
                <div>
                  <b>每個答案，都有跡可循</b>
                  <p>從課程片段找到線索，點一下回到關鍵時刻。</p>
                  <span className="pill">↗ 回到來源片段 · 02:18</span>
                </div>
              </div>
            </div>
            <div className="features">
              <span>
                <Check size={15} /> 課程專屬問答
              </span>
              <span>
                <Check size={15} /> 來源時間引用
              </span>
              <span>
                <Check size={15} /> 學習進度追蹤
              </span>
            </div>
          </div>
          <footer>
            DESIGNED FOR FOCUSED LEARNING <span>FOCUSFLOW / 2026</span>
          </footer>
        </section>
        <section className="login">
          <div className="topnote">
            你的專屬學習空間 <span>✦</span>
          </div>
          <div className="loginbox">
            <div className="smallbadge">
              <GraduationCap size={16} /> LEARN WITH CLARITY
            </div>
            <h2>
              {register
                ? "開始你的學習旅程"
                : role === "admin"
                  ? "管理員登入"
                  : "歡迎回來"}
            </h2>
            <p>登入 FocusFlow，接續你的每一個好奇。</p>
            {role !== "admin" && !register && (
              <div className="roles">
                {[
                  ["student", "我是學生"],
                  ["teacher", "我是教師"],
                ].map(([v, t]) => (
                  <button
                    key={v}
                    onClick={() => Role(v)}
                    className={role === v ? "selected" : ""}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={login}>
              {register && (
                <label>
                  姓名
                  <input
                    name="name"
                    required
                    placeholder="怎麼稱呼你？"
                    maxLength="80"
                  />
                </label>
              )}
              <label>
                電子郵件
                <input
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  required
                  autoComplete="username"
                />
              </label>
              <label>
                密碼
                <input
                  name="password"
                  type="password"
                  minLength="8"
                  placeholder="輸入至少 8 字元密碼"
                  required
                  autoComplete={register ? "new-password" : "current-password"}
                />
              </label>
              {error && (
                <div role="alert" className="error">
                  {error}
                </div>
              )}
              <button className="primary submit" disabled={busy}>
                {busy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : register ? (
                  "建立學生帳號"
                ) : (
                  "登入學習空間"
                )}
                {!busy && <ArrowRight size={18} />}
              </button>
            </form>
            {role !== "admin" && (
              <div className="signup">
                {register ? "已經有帳號了？" : "第一次使用 FocusFlow？"}{" "}
                <button
                  onClick={() => {
                    R(!register);
                    E("");
                  }}
                >
                  {register ? "返回登入" : "建立學生帳號"}{" "}
                  <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            <div className="privacy">
              <Shield size={15} /> 教師與管理員帳號由系統管理員建立
            </div>
          </div>
          <div className="loginbottom">
            專注一點，理解更多。<span>© 2026 FocusFlow AI</span>
          </div>
        </section>
      </main>
    );
  return (
    <div className="app">
      <aside>
        <a className="brand" href="/">
          <span className="brandmark">
            <Sparkles size={22} />
          </span>
          focusflow<span className="ai">AI</span>
        </a>
        <small className="navlabel">你的學習工作台</small>
        {[
          ["overview", "總覽", LayoutDashboard],
          ["courses", staff ? "課程管理" : "我的課程", BookOpen],
          ...(staff ? [["create", "新增課程", Plus]] : []),
        ].map(([id, title, Icon]) => (
          <button
            key={id}
            onClick={() => {
              P(id);
              E("");
            }}
            className={"nav " + (page === id ? "active" : "")}
          >
            <Icon size={19} />
            {title}
          </button>
        ))}
        <div className="asidebottom">
          <div className="avatar">{user.name[0]}</div>
          <div>
            <b>{user.name}</b>
            <small>
              {{ student: "學生", teacher: "教師", admin: "管理員" }[user.role]}
            </small>
          </div>
          <button
            aria-label="登出"
            onClick={() => {
              sessionStorage.removeItem("focusflow.token");
              U(null);
              C([]);
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <span>
            工作台{" "}
            <span className="muted">
              {" "}
              /{" "}
              {page === "overview"
                ? "總覽"
                : page === "course"
                  ? course?.course.title
                  : "課程"}
            </span>
          </span>
          <span className="pill">本機開發環境</span>
        </header>
        <main className="content">
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {page === "overview" && (
            <>
              <div className="eyebrow">YOUR LEARNING, IN FOCUS</div>
              <h1>
                你好，{user.name} <span className="wave">✦</span>
              </h1>
              <p className="muted">讓每個問題，都成為理解的起點。</p>
              <div className="stats">
                {[
                  [
                    courses.length,
                    staff ? "管理中的課程" : "修習中的課程",
                    BookOpen,
                  ],
                  ["—", "本週提問", Sparkles],
                  ["—", "平均學習進度", GraduationCap],
                ].map(([n, t, Icon]) => (
                  <div className="stat" key={t}>
                    <Icon size={20} />
                    <h2>{n}</h2>
                    <span>{t}</span>
                  </div>
                ))}
              </div>
              <div className="sectionheading">
                <h2>{staff ? "你的教學空間" : "接續你的學習"}</h2>
                <button onClick={() => P("courses")}>
                  查看全部 <ArrowRight size={16} />
                </button>
              </div>
              <CourseCards courses={courses} open={open} />
              <div className="notice">
                <Sparkles />
                <div>
                  <b>有來源，才有真正的理解。</b>
                  <p>
                    進入課程後，依據實際教材片段搜尋；外部 AI
                    尚未設定時會明確告知。
                  </p>
                </div>
              </div>
            </>
          )}
          {page === "courses" && (
            <>
              <div className="eyebrow">COURSES</div>
              <div className="sectionheading">
                <h1>{staff ? "課程管理" : "我的課程"}</h1>
                {staff && (
                  <button className="primary" onClick={() => P("create")}>
                    <Plus size={16} />
                    新增課程
                  </button>
                )}
              </div>
              <CourseCards courses={courses} open={open} />
            </>
          )}
          {page === "create" && (
            <>
              <h1>建立新的教學空間</h1>
              <form className="panel" onSubmit={create}>
                <label>
                  課程名稱
                  <input name="title" required />
                </label>
                <label>
                  課程說明
                  <textarea name="description" rows="4" />
                </label>
                <label>
                  發布狀態
                  <select name="status">
                    <option value="draft">草稿</option>
                    <option value="published">已發布</option>
                    <option value="archived">已封存</option>
                  </select>
                </label>
                <button disabled={busy} className="primary">
                  建立課程
                </button>
              </form>
            </>
          )}
          {page === "course" && course && (
            <>
              <button onClick={() => P("courses")}>← 返回課程</button>
              <h1>{course.course.title}</h1>
              <p className="muted">{course.course.description}</p>
              {staff && (
                <form
                  className="panel"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api(
                        `/courses/${course.course._id}/enrollments`,
                        Object.fromEntries(new FormData(e.currentTarget)),
                      );
                      E("學生已加入課程");
                    } catch (e) {
                      E(e.message);
                    }
                  }}
                >
                  <h3>加入修課學生</h3>
                  <label>
                    學生完整 Email
                    <input name="email" type="email" required />
                  </label>
                  <button className="primary">加入學生</button>
                </form>
              )}
              <div className="empty">
                <Play size={32} />
                <h3>{course.videos.length ? "課程影片" : "還沒有影片"}</h3>
                <p>
                  {course.videos.length
                    ? "影片功能待後端驗收後開放。"
                    : "教師加入影片並完成處理後，即可開始學習與提問。"}
                </p>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function CourseCards({ courses, open }) {
  return courses.length ? (
    <div className="cards">
      {courses.map((c, i) => (
        <button className="coursecard" onClick={() => open(c)} key={c._id}>
          <div className={"cover tone" + (i % 3)}>
            <BookOpen size={40} />
            <span>FOCUSFLOW CLASSROOM</span>
          </div>
          <div className="cardbody">
            <span className="pill">
              {
                { published: "已發布", draft: "草稿", archived: "已封存" }[
                  c.status
                ]
              }
            </span>
            <h3>{c.title}</h3>
            <p>{c.description || "把好奇轉為理解，每一次學習都更有方向。"}</p>
            <div className="cardfoot">
              進入課程 <ArrowUpRight size={18} />
            </div>
          </div>
        </button>
      ))}
    </div>
  ) : (
    <div className="empty">
      <BookOpen size={32} />
      <h3>你的課程，從這裡開始</h3>
      <p>學生帳號需由教師加入修課名單；教師可建立第一門課程。</p>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
