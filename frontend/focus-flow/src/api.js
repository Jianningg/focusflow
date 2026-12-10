export async function api(path, body, method) {
  let r;
  try {
    r = await fetch("/api/v1" + path, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        "Content-Type": "application/json",
        ...(sessionStorage.getItem("focusflow.token")
          ? {
              Authorization:
                "Bearer " + sessionStorage.getItem("focusflow.token"),
            }
          : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw Error("無法連線至服務，請稍後重試");
  }
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error("服務尚未啟動，請確認資料庫與後端連線");
  }
  if (!r.ok)
    throw Object.assign(Error(data.error || "服務暫時無法使用"), {
      status: r.status,
    });
  return data;
}
