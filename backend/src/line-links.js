const objectId = /^[a-f\d]{24}$/i;

function officialLineUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["line.me", "lin.ee"].includes(url.hostname) &&
      !url.username && !url.password && !url.port ? url.href : null;
  } catch {
    return null;
  }
}

// `automatic` means the message is prefilled. The learner must still send it in LINE.
export function makeLineBindingLink({ code, botId, friendUrl } = {}) {
  if (!/^[a-z\d_-]{1,128}$/i.test(code || ""))
    return { url: null, automatic: false, instructions: "綁定碼無效，請重新產生。" };
  if (typeof botId === "string" && /^@[a-z\d._-]{1,100}$/i.test(botId)) {
    return {
      url: `https://line.me/R/oaMessage/${encodeURIComponent(botId)}/?${encodeURIComponent(`綁定 ${code}`)}`,
      automatic: true,
      instructions: "掃描 QR 或開啟 LINE 後，請傳送已填入的綁定訊息；傳送後才會完成綁定。",
    };
  }
  const url = officialLineUrl(friendUrl);
  return {
    url,
    automatic: false,
    instructions: url
      ? `請先加入官方帳號，再手動輸入並傳送：綁定 ${code}`
      : `官方帳號連結尚未設定。若已加入官方帳號，請手動輸入並傳送：綁定 ${code}`,
  };
}

export function makeCourseCitationLink({ baseUrl, courseId, videoId, start = 0 } = {}) {
  if (!objectId.test(courseId || "") || !objectId.test(videoId || "") || !Number.isFinite(Number(start))) return null;
  try {
    const url = new URL(baseUrl);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) || url.username || url.password) return null;
    url.search = "";
    url.hash = "";
    url.searchParams.set("video", videoId);
    url.searchParams.set("t", String(Math.max(0, Math.floor(Number(start)))));
    url.hash = `course/${courseId}`;
    return url.href;
  } catch {
    return null;
  }
}
