import { useState } from "react";
export default function useAction() {
  const [error, E] = useState(""),
    [success, S] = useState(""),
    [busy, B] = useState(false);
  const run = async (fn, message) => {
    E("");
    S("");
    B(true);
    try {
      await fn();
      if (message) S(message);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  };
  return { error, success, busy, run };
}
