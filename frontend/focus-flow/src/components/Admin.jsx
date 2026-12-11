import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Plus,
  Search,
  Users,
  GraduationCap,
  Shield,
} from "lucide-react";
import { api } from "../api";
import { Alert, Pending } from "./shared";
import useAction from "./useAction";
const roleNames = {
  admin: "管理員",
  teacher: "教師",
  student: "學生",
};
export default function Admin() {
  const action = useAction();
  const [users, setUsers] = useState(null);
  const [services, setServices] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [role, setRole] = useState("teacher");
  const firstField = useRef(null);
  const load = () => api("/admin/users").then((data) => setUsers(data.users));
  useEffect(() => {
    load().catch((error) => action.run(() => Promise.reject(error)));
    api("/admin/services")
      .then((data) => setServices(data.services))
      .catch((error) => action.run(() => Promise.reject(error)));
  }, []);
  const teachers = users?.filter((user) => user.role === "teacher").length;
  const students = users?.filter((user) => user.role === "student").length;
  const query = search.trim().toLocaleLowerCase();
  const visible = users?.filter(
    (user) =>
      (filter === "all" || user.role === filter) &&
      `${user.name} ${user.email}`.toLocaleLowerCase().includes(query),
  );
  return (
    <div className="admin-workspace">
      <div className="ff-page-heading">
        <div>
          <div className="eyebrow">WORKSPACE / PEOPLE</div>
          <h1>使用者與權限</h1>
          <p className="muted">先準備帳號，再讓每一堂課開始運作。</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => firstField.current?.focus()}
        >
          <Plus className="icon" />
          建立使用者
        </button>
      </div>
      <Alert {...action} />
      <div className="admin-metrics" aria-label="使用者統計">
        {[
          [users?.length, "全部使用者", Users],
          [teachers, "教師", Shield],
          [students, "學生", GraduationCap],
        ].map(([count, title, Icon]) => (
          <div className="stat" key={title}>
            <p className="stat-label">
              <Icon className="icon" />
              {title}
            </p>
            <div className="stat-row">
              <p className="stat-value">{count ?? "—"}</p>
            </div>
          </div>
        ))}
      </div>
      {users && (!teachers || !students) && (
        <section className="alert" aria-label="首次設定引導">
          <div className="alert-body">
            <p className="alert-title">把第一堂課準備好</p>
            <p className="alert-description">
              先建立教師帳號，教師就能新增課程、加入教材並指派學生。學生也可以從一般入口自行註冊。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setRole(!teachers ? "teacher" : "student");
              firstField.current?.focus();
            }}
          >
            建立第一位{!teachers ? "教師" : "學生"}
          </button>
        </section>
      )}
      <div className="admin-columns">
        <section className="card users-card" aria-labelledby="users-title">
          <div className="card-header">
            <h2 className="card-title" id="users-title">
              使用者名單
            </h2>
            <p className="card-description">
              管理身分與帳號狀態，停用後將無法繼續存取。
            </p>
          </div>
          <div className="card-body">
            <div className="user-filters">
              <label className="field">
                搜尋使用者
                <input
                  className="input"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="姓名或 Email"
                />
              </label>
              <label className="field">
                身分篩選
                <select
                  className="select"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                >
                  <option value="all">全部身分</option>
                  {Object.entries(roleNames).map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!users ? (
              <Pending />
            ) : !visible.length ? (
              <div className="empty">
                <Search className="icon empty-media" aria-hidden="true" />
                <h3 className="empty-title">沒有符合條件的使用者</h3>
                <p className="empty-description">
                  試試其他姓名、Email，或清除篩選條件。
                </p>
                <div className="empty-actions">
                  <button
                    className="btn"
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setFilter("all");
                    }}
                  >
                    清除篩選
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="users-table-scroll"
                tabIndex={0}
                aria-label="使用者名單，可水平捲動"
              >
                <table className="table table-compact">
                  <caption className="sr-only">使用者帳號名單</caption>
                  <thead>
                    <tr className="table-row">
                      {["使用者", "身分", "狀態", "操作"].map((title) => (
                        <th key={title} className="table-heading" scope="col">
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((user) => (
                      <tr className="table-row" key={user.id}>
                        <th className="table-cell table-primary" scope="row">
                          <b>{user.name}</b>
                          <span className="user-email">{user.email}</span>
                        </th>
                        <td className="table-cell">
                          <span className="badge">{roleNames[user.role]}</span>
                        </td>
                        <td className="table-cell">
                          <span
                            className={
                              "badge " + (user.active ? "badge-success" : "")
                            }
                          >
                            {user.active ? "啟用中" : "已停用"}
                          </span>
                        </td>
                        <td className="table-cell">
                          {user.role === "admin" ? (
                            <span className="muted">管理員</span>
                          ) : (
                            <button
                              type="button"
                              className={
                                "btn btn-xs " + (user.active ? "btn-quiet" : "")
                              }
                              disabled={action.busy}
                              aria-label={`${user.active ? "停用" : "啟用"} ${user.name}`}
                              onClick={() =>
                                action.run(async () => {
                                  await api(
                                    `/admin/users/${user.id}`,
                                    {
                                      active: !user.active,
                                    },
                                    "PATCH",
                                  );
                                  await load();
                                }, "帳號狀態已更新")
                              }
                            >
                              {user.active ? "停用" : "啟用"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {users && (
              <p className="ff-list-caption" role="status">
                顯示 {visible.length} 位，共 {users.length} 位使用者
              </p>
            )}
          </div>
        </section>
        <section className="card create-user-card">
          <div className="card-header">
            <h2 className="card-title" id="create-user-title">
              建立使用者
            </h2>
            <p className="card-description">
              建立後，使用者從一般入口選擇對應身分登入。
            </p>
          </div>
          <form
            className="card-body"
            aria-labelledby="create-user-title"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const body = Object.fromEntries(new FormData(form));
              action.run(async () => {
                await api("/admin/users", body);
                form.reset();
                await load();
              }, "使用者已建立");
            }}
          >
            <label className="field">
              姓名
              <input
                className="input"
                ref={firstField}
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                placeholder="例如：王老師"
              />
            </label>
            <label className="field">
              Email
              <input
                className="input"
                name="email"
                type="email"
                autoComplete="off"
                required
                placeholder="name@example.com"
              />
            </label>
            <div className="field">
              <label htmlFor="new-user-password">初始密碼</label>
              <input
                className="input"
                id="new-user-password"
                name="password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                aria-describedby="password-hint"
                required
              />
              <p className="field-hint" id="password-hint">
                至少 8 個字元。請私下交付帳密，勿使用公開的示範密碼。
              </p>
            </div>
            <label className="field">
              身分
              <select
                className="select"
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="teacher">教師</option>
                <option value="student">學生</option>
              </select>
            </label>
            <button className="btn btn-primary" disabled={action.busy}>
              {action.busy ? "建立中…" : "建立帳號"}
            </button>
          </form>
        </section>
      </div>
      <div className="accordion admin-secondary">
        <details className="accordion-item">
          <summary className="accordion-trigger">
            發布全站公告
            <ChevronDown className="icon accordion-chevron" />
          </summary>
          <div className="accordion-content">
            <form
              aria-label="發布全站公告"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                action.run(async () => {
                  await api(
                    "/admin/announcements",
                    Object.fromEntries(new FormData(form)),
                  );
                  form.reset();
                }, "公告已發送至站內通知");
              }}
            >
              <label className="field">
                公告內容
                <textarea
                  className="input"
                  name="title"
                  rows={3}
                  required
                  maxLength={300}
                />
              </label>
              <button className="btn" disabled={action.busy}>
                發送公告
              </button>
            </form>
          </div>
        </details>
        <details className="accordion-item">
          <summary className="accordion-trigger">
            外部服務連線
            <ChevronDown className="icon accordion-chevron" />
          </summary>
          <div className="accordion-content">
            <p className="muted">
              未設定的外部功能不影響基本帳號、課程與原文檢索。
            </p>
            <div className="service-grid">
              {services ? (
                Object.entries(services).map(([key, service]) => (
                  <article className="card card-flat" key={key}>
                    <div className="card-header">
                      <h3 className="card-title">{key.toUpperCase()}</h3>
                      <span
                        className={
                          "badge card-action " +
                          (service.available ? "badge-success" : "")
                        }
                      >
                        {service.available
                          ? "可用"
                          : service.configured
                            ? "尚未驗證"
                            : "待設定"}
                      </span>
                      <p className="card-description">{service.detail}</p>
                    </div>
                  </article>
                ))
              ) : (
                <Pending />
              )}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
