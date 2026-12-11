import { Segment } from "./models.js";
import { cosine } from "./embeddings.js";

// Course scope is enforced by the caller passing only authorized video ids.
// VECTOR_SEARCH=atlas uses the Atlas index once it is confirmed READY;
// otherwise similarity is computed in-process (small courses, tests, local dev).
export async function semanticRetrieve(vector, videoIds, k = 15) {
  if (process.env.VECTOR_SEARCH === "atlas") {
    return Segment.aggregate([
      {
        $vectorSearch: {
          index: process.env.VECTOR_INDEX || "text_embedding_index",
          path: "embedding",
          queryVector: vector,
          filter: { video: { $in: videoIds } },
          numCandidates: Math.max(100, k * 10),
          limit: k,
        },
      },
      {
        $project: {
          course: 1,
          video: 1,
          start: 1,
          end: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);
  }
  const segments = await Segment.find({
    video: { $in: videoIds },
    "embedding.0": { $exists: true },
  }).lean();
  return segments
    .map(({ embedding, ...s }) => ({ ...s, score: cosine(vector, embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
