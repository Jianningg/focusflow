import mongoose from "mongoose";
import { Video } from "./models.js";
import { fail } from "./auth.js";
export const VideoReference =
  mongoose.models.VideoReference ||
  mongoose.model(
    "VideoReference",
    new mongoose.Schema({
      course: String,
      youtubeId: String,
      video: String,
    }).index({ course: 1, youtubeId: 1 }, { unique: true }),
  );
export async function claimVideo(course, youtubeId, video) {
  if (!youtubeId) return;
  await VideoReference.init();
  if (
    await Video.exists({
      _id: { $ne: video },
      youtubeId,
      $or: [{ course }, { courses: course }],
    })
  )
    fail(409, "此課程已包含相同 YouTube 影片");
  let claim;
  try {
    claim = await VideoReference.findOneAndUpdate(
      { course, youtubeId },
      { $setOnInsert: { video } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (e) {
    if (e.code === 11000) fail(409, "此課程已包含相同 YouTube 影片");
    throw e;
  }
  if (claim.video !== String(video)) fail(409, "此課程已包含相同 YouTube 影片");
}
