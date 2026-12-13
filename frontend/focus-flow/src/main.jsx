// Establish cascade layer order before importing components with their own styles.
import "./ui.css";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  BookOpen,
  LayoutDashboard,
  Plus,
  Bell,
  UserRound,
  MessageSquare,
  Shield,
  LogOut,
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  Clapperboard,
  LoaderCircle,
} from "lucide-react";
import { api } from "./api";
import { canEnter } from "./entry";
import Auth from "./components/Auth";
import CourseLearning from "./components/CourseLearning";
import {
  Profile,
  Notifications,
  Feedback,
} from "./components/AccountPanels";
import Shorts from "./components/Shorts";
import Admin from "./components/Admin";
const names = {
  overview: "總覽",
  courses: "課程",
  course: "課程學習",
  create: "新增課程",
  profile: "個人資料",
  notifications: "通知中心",
  feedback: "問題回報",
  admin: "系統管理",
  shorts: "精選短片",
};
const getRoute = () => {
  const [page = "overview", id] = location.hash.slice(1).split("/");
  return {
    page: names[page] ? page : "overview",
    id,
  };
};
export default function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(
      !!sessionStorage.getItem("focusflow.token"),
    ),
    [route, setRoute] = useState(getRoute),
    [courses, setCourses] = useState([]),
    [courseStatus, setCourseStatus] = useState("loading"),
    [courseError, setCourseError] = useState(""),
    [error, setError] = useState(""),
    [dashboard, setDashboard] = useState(null),
    [busy, setBusy] = useState(false);
  const courseRequest = useRef(0);
  const navigate = (page, id) => {
    location.hash = page + (id ? "/" + id : "");
    setError("");
  };
  useEffect(() => {
    const f = () => setRoute(getRoute());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    if (sessionStorage.getItem("focusflow.token"))
      api("/auth/me")
        .then((d) => setUser(d.user))
        .catch((e) => {
          sessionStorage.removeItem("focusflow.token");
          setError(e.message);
        })
        .finally(() => setLoading(false));
  }, []);
  const refresh = async () => {
    const request = ++courseRequest.current;
    setCourseStatus("loading");
    setCourseError("");
    try {
      const data = await api("/courses");
      if (request !== courseRequest.current) return;
      setCourses(data.courses);
      setCourseStatus("ready");
    } catch (error) {
      if (request !== courseRequest.current) return;
      setCourseError(error.message);
      setCourseStatus("error");
    }
  };
  useEffect(() => {
    if (user && canEnter(location.pathname, user)) {
      refresh();
      api("/dashboard")
        .then(setDashboard)
        .catch(() => setDashboard(null));
    }
  }, [user, route.page]);
  const staff = user?.role !== "student";
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api(
        "/courses",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      await refresh();
      navigate("course", d.course._id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <main className="loading">
        <LoaderCircle className="icon spin" />
        正在恢復登入狀態…
      </main>
    );
  if (!user) return <Auth onLogin={setUser} />;
  if (!canEnter(location.pathname, user))
    return (
      <main className="loading">
        <Shield className="icon" />
        <h1>無管理員存取權限</h1>
        <a href="/">返回一般入口</a>
      </main>
    );
  const nav = [
    ["overview", "總覽", LayoutDashboard],
    ["courses", staff ? "課程管理" : "我的課程", BookOpen],
    ...(staff ? [["create", "新增課程", Plus]] : []),
    ["shorts", "精選短片", Clapperboard],
    ["notifications", "通知中心", Bell],
    ["profile", "個人資料", UserRound],
    ["feedback", "問題回報", MessageSquare],
    ...(user.role === "admin" ? [["admin", "系統管理", Shield]] : []),
  ];
  return (
    <div className="app">
      <aside>
        <a className="brand" href="#overview">
          <span className="brandmark">
            <Sparkles size={22} className="icon" />
          </span>
          focusflow<span className="ai">AI</span>
        </a>
        <small className="navlabel">你的{staff ? "教學" : "學習"}工作台</small>
        <nav>
          {nav.map(([p, t, Icon]) => (
            <button
              key={p}
              className={
                "btn btn-quiet " +
                ("app-nav-item " + (route.page === p ? "active" : ""))
              }
              aria-current={route.page === p ? "page" : undefined}
              onClick={() => navigate(p)}
            >
              <Icon size={18} className="icon" />
              <span>{t}</span>
              {p === "notifications" &&
                dashboard?.counts.unreadNotifications > 0 && (
                  <span className="count">
                    {dashboard.counts.unreadNotifications}
                  </span>
                )}
            </button>
          ))}
        </nav>
        <div className="asidebottom">
          <div className="avatar">{user.name?.[0]}</div>
          <div>
            <b>{user.name}</b>
            <small>
              {
                {
                  student: "學生",
                  teacher: "教師",
                  admin: "管理員",
                }[user.role]
              }
            </small>
          </div>
          <button
            aria-label="登出"
            onClick={() => {
              sessionStorage.removeItem("focusflow.token");
              setUser(null);
              courseRequest.current++;
              setCourses([]);
              setCourseStatus("loading");
              setCourseError("");
              setDashboard(null);
              location.hash = "overview";
            }}
            className="btn btn-quiet"
          >
            <LogOut size={18} className="icon" />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <span>
            工作台 <span className="muted">/ {names[route.page]}</span>
          </span>
          <div className="headerend">
            <span className="environment">
              <i />
              專注學習工作台
            </span>
            <button
              aria-label="開啟通知中心"
              onClick={() => navigate("notifications")}
              className="btn btn-quiet"
            >
              <Bell size={18} className="icon" />
            </button>
          </div>
        </header>
        <main className="content">
          {error && (
            <div className="error" role="alert">
              {error}
              <button
                onClick={() => {
                  setError("");
                  refresh();
                }}
                className="btn btn-quiet"
              >
                重試
              </button>
            </div>
          )}
          {route.page === "overview" && (
            <>
              <div className="eyebrow">YOUR LEARNING, IN FOCUS</div>
              <h1>
                你好，{user.name}
                <span className="wave">✦</span>
              </h1>
              <p className="muted">
                {staff
                  ? "從一份好教材開始，讓理解持續發生。"
                  : "讓每個問題，都成為理解的起點。"}
              </p>
              <div className="stats">
                {[
                  [
                    courseStatus === "ready" ? courses.length : "—",
                    staff ? "管理中的課程" : "修習中的課程",
                    BookOpen,
                  ],
                  [dashboard?.counts.questions ?? "—", "累計提問", Sparkles],
                  [
                    dashboard?.counts.completedVideos ?? "—",
                    "已完成影片",
                    GraduationCap,
                  ],
                ].map(([v, t, Icon]) => (
                  <div className="stat" key={t}>
                    <Icon size={21} className="icon" />
                    <h2 className="stat-value">{v}</h2>
                    <span className="stat-label">{t}</span>
                  </div>
                ))}
              </div>
              <div className="sectionheading">
                <h2>{staff ? "你的教學空間" : "接續你的學習"}</h2>
                <button
                  onClick={() => navigate("courses")}
                  className="btn btn-quiet"
                >
                  查看全部 <ArrowRight size={16} className="icon" />
                </button>
              </div>
              <CourseCards
                status={courseStatus}
                error={courseError}
                onRetry={refresh}
                role={user.role}
                onCreate={() => navigate("create")}
                courses={courses.slice(0, 3)}
                open={(c) => navigate("course", c._id)}
              />
              <div className="notice">
                <Sparkles className="icon" />
                <div>
                  <b>有來源，才有真正的理解。</b>
                  <p>
                    使用「課程片段檢索」尋找教材原文，再點選時間引用回到影片。此模式未使用生成式
                    AI。
                  </p>
                </div>
              </div>
            </>
          )}
          {route.page === "courses" && (
            <>
              <div className="eyebrow">YOUR CLASSROOM</div>
              <div className="sectionheading">
                <h1>{staff ? "課程管理" : "我的課程"}</h1>
                {staff && (
                  <button
                    className="btn btn-primary primary"
                    onClick={() => navigate("create")}
                  >
                    <Plus size={17} className="icon" />
                    新增課程
                  </button>
                )}
              </div>
              <CourseCards
                status={courseStatus}
                error={courseError}
                onRetry={refresh}
                role={user.role}
                onCreate={() => navigate("create")}
                courses={courses}
                open={(c) => navigate("course", c._id)}
              />
            </>
          )}
          {route.page === "create" && staff && (
            <>
              <div className="eyebrow">CREATE A CLASSROOM</div>
              <h1>建立新的教學空間</h1>
              <p className="muted">先建立課程，再加入教材與修課學生。</p>
              <form className="card app-panel" onSubmit={create}>
                <label className="field">
                  課程名稱
                  <input
                    name="title"
                    required
                    maxLength={120}
                    placeholder="例如：資料庫系統入門"
                    className="input"
                  />
                </label>
                <label className="field">
                  課程說明
                  <textarea name="description" rows={4} className="input" />
                </label>
                <label className="field">
                  發布狀態
                  <select name="status" className="select">
                    <option value="draft">草稿</option>
                    <option value="published">已發布</option>
                    <option value="archived">已封存</option>
                  </select>
                </label>
                <button className="btn btn-primary primary" disabled={busy}>
                  {busy ? "建立中…" : "建立課程"}
                </button>
              </form>
            </>
          )}
          {route.page === "course" && route.id && (
            <CourseLearning
              key={route.id}
              id={route.id}
              user={user}
              onBack={() => navigate("courses")}
              onChanged={refresh}
            />
          )}
          {route.page === "profile" && <Profile user={user} onUser={setUser} />}
          {route.page === "notifications" && <Notifications />}
          {route.page === "feedback" && (
            <Feedback admin={user.role === "admin"} />
          )}
          {route.page === "admin" && user.role === "admin" && <Admin />}
          {route.page === "shorts" && <Shorts courses={courses} user={user} />}
        </main>
      </div>
    </div>
  );
}
function CourseCards({
  courses,
  open,
  role,
  onCreate,
  status,
  error,
  onRetry,
}) {
  if (status === "loading")
    return (
      <div className="pending" role="status">
        <LoaderCircle className="icon spin" />
        正在讀取課程…
      </div>
    );
  if (status === "error")
    return (
      <div className="alert alert-danger" role="alert">
        <div className="alert-body">
          <p className="alert-title">課程暫時無法讀取</p>
          <p className="alert-description">{error}</p>
        </div>
        <button className="btn" type="button" onClick={onRetry}>
          重試課程
        </button>
      </div>
    );
  return courses.length ? (
    <div className="cards">
      {courses.map((c, i) => (
        <button
          className="card card-interactive coursecard"
          key={c._id}
          onClick={() => open(c)}
        >
          <div className={"cover tone" + (i % 3)}>
            <div className="course-glyph">
              <span />
              <span />
              <span />
            </div>
            <span>FOCUSFLOW CLASSROOM</span>
          </div>
          <div className="cardbody">
            <span className="pill">
              {
                {
                  published: "已發布",
                  draft: "草稿",
                  archived: "已封存",
                }[c.status]
              }
            </span>
            <h3>{c.title}</h3>
            <p>{c.description || "尚未填寫課程說明"}</p>
            <div className="cardfoot">
              進入課程
              <ArrowUpRight size={18} className="icon" />
            </div>
          </div>
        </button>
      ))}
    </div>
  ) : (
    <div className="empty">
      <BookOpen className="icon empty-media" size={32} />
      <h3 className="empty-title">
        {role === "student" ? "等待教師加入課程" : "建立你的第一門課程"}
      </h3>
      <p className="empty-description">
        {role === "student"
          ? "確認你目前的登入 Email，再請教師將你加入修課名單。課程發布後就會出現在這裡。"
          : "先建立課程，再加入教材、指派學生，準備好後即可發布。"}
      </p>
      {role !== "student" && (
        <div className="empty-actions">
          <button className="btn btn-primary" type="button" onClick={onCreate}>
            建立第一門課程
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
