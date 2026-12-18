"use client";

import { useEffect } from "react";

/**
 * Attribution is decided on the server as part of the actual answer, only
 * when pedagogically useful. Never rewrite a response or inject an EPPPN
 * sentence on the client (including identity, social and ungrounded turns).
 * Keep the existing visual cleanup of legacy knowledge badges.
 */
export default function ErnestoEpppnGrounding() {
  useEffect(() => {
    const removeLegacyBadges = () => {
      document.querySelectorAll<HTMLElement>(".epppnKnowledgeBadge").forEach((badge) => badge.remove());
    };
    removeLegacyBadges();
    const observer = new MutationObserver(removeLegacyBadges);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
