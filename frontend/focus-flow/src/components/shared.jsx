import React from "react";
import { LoaderCircle, Inbox } from "lucide-react";
export const time = (n = 0) =>
  `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
export function Empty({ title = "還沒有資料", children }) {
  return (
    <div className="empty">
      <Inbox className="icon empty-media" size={28} />
      <h3 className="empty-title">{title}</h3>
      <p className="empty-description">{children}</p>
    </div>
  );
}
export function Pending() {
  return (
    <div className="pending">
      <LoaderCircle className="spin" size={20} />
      正在載入…
    </div>
  );
}
export function Alert({ error, success }) {
  return (
    <>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}
    </>
  );
}
export async function upload(path, form, method = "POST") {
  const r = await fetch("/api/v1" + path, {
    method,
    headers: {
      Authorization: "Bearer " + sessionStorage.getItem("focusflow.token"),
    },
    body: form,
  });
  let d;
  try {
    d = await r.json();
  } catch {
    throw Error("服務回應無法讀取");
  }
  if (!r.ok) throw Error(d.error || "上傳失敗");
  return d;
}
