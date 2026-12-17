"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { logEvent } from "firebase/analytics";
import { initAnalytics } from "@/lib/firebase/client";

export function FirebaseAnalytics() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const trackPageView = async () => {
      const analytics = await initAnalytics();
      if (analytics) {
        logEvent(analytics, "page_view", {
          page_path: pathname,
          page_search: searchParams?.toString() || "",
        });
      }
    };

    trackPageView();
  }, [pathname, searchParams]);

  return null;
}
