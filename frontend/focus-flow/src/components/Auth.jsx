import React, { useState, useEffect } from "react";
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
import { api } from "../api";
export default function Auth({ onLogin }) {
  const [error, E] = useState(""),
    [register, R] = useState(false),
    [role, Role] = useState(
      location.pathname === "/admin" ? "admin" : "student",
    ),
    [busy, B] = useState(false),
    [forgot, F] = useState(false),
    [reset, Reset] = useState(false),
    [notice, N] = useState("");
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
      onLogin(d.user);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <main className="auth">
      <section className="story">
        <a className="brand" href="/">
          <span className="brandmark">
            <Sparkles size={23} className="icon" />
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
                <Play fill="currentColor" className="icon" />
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
                <Sparkles size={18} className="icon" />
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
              <Check size={15} className="icon" /> 課程專屬問答
            </span>
            <span>
              <Check size={15} className="icon" /> 來源時間引用
            </span>
            <span>
              <Check size={15} className="icon" /> 學習進度追蹤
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
            <GraduationCap size={16} className="icon" /> LEARN WITH CLARITY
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
                  aria-pressed={role === v}
                  className={"btn btn-quiet " + (role === v ? "selected" : "")}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {forgot ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                E("");
                N("");
                B(true);
                try {
                  const d = Object.fromEntries(new FormData(e.currentTarget));
                  await api(
                    reset ? "/auth/reset-password" : "/auth/forgot-password",
                    d,
                  );
                  N(
                    reset
                      ? "密碼已更新，請返回登入。"
                      : "驗證碼已寄出，請查看信箱。",
                  );
                  if (!reset) Reset(true);
                } catch (e) {
                  E(e.message);
                } finally {
                  B(false);
                }
              }}
            >
              <h3>{reset ? "重設密碼" : "忘記密碼"}</h3>
              <label className="field">
                電子郵件
                <input name="email" type="email" required className="input" />
              </label>
              {reset && (
                <>
                  <label className="field">
                    六位數驗證碼
                    <input
                      name="code"
                      pattern="[0-9]{6}"
                      required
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
                </>
              )}
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              {notice && (
                <div className="success" role="status">
                  {notice}
                </div>
              )}
              <button
                className="btn btn-primary primary submit"
                disabled={busy}
              >
                {reset ? "重設密碼" : "寄送驗證碼"}
              </button>
              <button
                className="btn btn-quiet text-button"
                type="button"
                onClick={() => {
                  F(false);
                  E("");
                  N("");
                }}
              >
                返回登入
              </button>
            </form>
          ) : (
            <form onSubmit={login}>
              {register && (
                <label className="field">
                  姓名
                  <input
                    name="name"
                    required
                    placeholder="怎麼稱呼你？"
                    maxLength="80"
                    className="input"
                  />
                </label>
              )}
              <label className="field">
                電子郵件
                <input
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  required
                  autoComplete="username"
                  className="input"
                />
              </label>
              <label className="field">
                密碼
                <input
                  name="password"
                  type="password"
                  minLength="8"
                  placeholder="輸入至少 8 字元密碼"
                  required
                  autoComplete={register ? "new-password" : "current-password"}
                  className="input"
                />
              </label>
              {error && (
                <div role="alert" className="error">
                  {error}
                </div>
              )}
              <button
                className="btn btn-primary primary submit"
                disabled={busy}
              >
                {busy ? (
                  <LoaderCircle className="icon spin" size={18} />
                ) : register ? (
                  "建立學生帳號"
                ) : (
                  "登入學習空間"
                )}
                {!busy && <ArrowRight size={18} className="icon" />}
              </button>
            </form>
          )}
          {!forgot && !register && (
            <button
              className="btn btn-quiet forgot-button"
              onClick={() => {
                F(true);
                E("");
                N("");
              }}
            >
              忘記密碼？
            </button>
          )}
          {role !== "admin" && (
            <div className="signup">
              {register ? "已經有帳號了？" : "第一次使用 FocusFlow？"}{" "}
              <button
                onClick={() => {
                  R(!register);
                  E("");
                }}
                className="btn btn-quiet"
              >
                {register ? "返回登入" : "建立學生帳號"}{" "}
                <ArrowUpRight size={14} className="icon" />
              </button>
            </div>
          )}
          <div className="privacy">
            <Shield size={15} className="icon" />{" "}
            教師與管理員帳號由系統管理員建立
          </div>
        </div>
        <div className="loginbottom">
          專注一點，理解更多。<span>© 2026 FocusFlow AI</span>
        </div>
      </section>
    </main>
  );
}
