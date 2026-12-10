export function canAccessCourse(user, course, enrolled) {
  if (user.role === "admin") return true;
  if (user.role === "teacher")
    return String(course.teacher) === String(user.id);
  return course.status === "published" && enrolled === true;
}
export function validateQuestion(q) {
  if (typeof q !== "string" || !q.trim() || [...q.trim()].length > 50)
    throw Object.assign(Error("問題需為 1 至 50 字"), { status: 400 });
  return q.trim();
}
export function retrieve(q, segments) {
  const words = [
    ...q.toLowerCase().matchAll(/[a-z0-9]+|[\p{Script=Han}]{2,}/gu),
  ].flatMap((m) => {
    const w = m[0];
    return /[\p{Script=Han}]/u.test(w)
      ? Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2))
      : [w];
  });
  return segments
    .map((s) => ({
      s,
      score: words.filter((w) => s.text.toLowerCase().includes(w)).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.s);
}
export function transitionVideo(from, to) {
  if (
    !(
      {
        queued: ["processing", "failed"],
        processing: ["completed", "failed"],
        failed: ["queued"],
        completed: [],
      }[from] || []
    ).includes(to)
  )
    throw Object.assign(Error("不合法的影片狀態轉換"), { status: 409 });
  return to;
}
