import React, { useState, useEffect } from "react";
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
  Admin,
  Shorts,
} from "./components/AccountPanels";
import "./style.css";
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
  return { page: names[page] ? page : "overview", id };
};
export default function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(
      !!sessionStorage.getItem("focusflow.token"),
    ),
    [route, setRoute] = useState(getRoute),
    [courses, setCourses] = useState([]),
    [error, setError] = useState(""),
    [dashboard, setDashboard] = useState(null),
    [busy, setBusy] = useState(false);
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
    try {
      const d = await api("/courses");
      setCourses(d.courses);
    } catch (e) {
      setError(e.message);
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
        <LoaderCircle className="spin" />
        正在恢復登入狀態…
      </main>
    );
  if (!user) return <Auth onLogin={setUser} />;
  if (!canEnter(location.pathname, user))
    return (
      <main className="loading">
        <Shield />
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
            <Sparkles size={22} />
          </span>
          focusflow<span className="ai">AI</span>
        </a>
        <small className="navlabel">你的{staff ? "教學" : "學習"}工作台</small>
        <nav>
          {nav.map(([p, t, Icon]) => (
            <button
              key={p}
              className={"nav " + (route.page === p ? "active" : "")}
              onClick={() => navigate(p)}
            >
              <Icon size={18} />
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
              {{ student: "學生", teacher: "教師", admin: "管理員" }[user.role]}
            </small>
          </div>
          <button
            aria-label="登出"
            onClick={() => {
              sessionStorage.removeItem("focusflow.token");
              setUser(null);
              setCourses([]);
              setDashboard(null);
              location.hash = "overview";
            }}
          >
            <LogOut size={18} />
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
              本機學習空間
            </span>
            <button
              aria-label="開啟通知中心"
              onClick={() => navigate("notifications")}
            >
              <Bell size={18} />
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
                    courses.length,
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
                    <Icon size={21} />
                    <h2>{v}</h2>
                    <span>{t}</span>
                  </div>
                ))}
              </div>
              <div className="sectionheading">
                <h2>{staff ? "你的教學空間" : "接續你的學習"}</h2>
                <button onClick={() => navigate("courses")}>
                  查看全部 <ArrowRight size={16} />
                </button>
              </div>
              <CourseCards
                courses={courses.slice(0, 3)}
                open={(c) => navigate("course", c._id)}
              />
              <div className="notice">
                <Sparkles />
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
                    className="primary"
                    onClick={() => navigate("create")}
                  >
                    <Plus size={17} />
                    新增課程
                  </button>
                )}
              </div>
              <CourseCards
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
              <form className="panel" onSubmit={create}>
                <label>
                  課程名稱
                  <input
                    name="title"
                    required
                    maxLength={120}
                    placeholder="例如：資料庫系統入門"
                  />
                </label>
                <label>
                  課程說明
                  <textarea name="description" rows={4} />
                </label>
                <label>
                  發布狀態
                  <select name="status">
                    <option value="draft">草稿</option>
                    <option value="published">已發布</option>
                    <option value="archived">已封存</option>
                  </select>
                </label>
                <button className="primary" disabled={busy}>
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
function CourseCards({ courses, open }) {
  return courses.length ? (
    <div className="cards">
      {courses.map((c, i) => (
        <button className="coursecard" key={c._id} onClick={() => open(c)}>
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
                { published: "已發布", draft: "草稿", archived: "已封存" }[
                  c.status
                ]
              }
            </span>
            <h3>{c.title}</h3>
            <p>{c.description || "尚未填寫課程說明"}</p>
            <div className="cardfoot">
              進入課程
              <ArrowUpRight size={18} />
            </div>
          </div>
        </button>
      ))}
    </div>
  ) : (
    <div className="empty">
      <BookOpen size={32} />
      <h3>你的課程，從這裡開始</h3>
      <p>學生需由教師加入修課名單；教師可建立第一門課程。</p>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
