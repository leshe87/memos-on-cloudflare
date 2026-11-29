import { useEffect, useMemo, useState } from "react";
import { matchPath, Outlet, useLocation } from "react-router-dom";
import type { MemoExplorerContext } from "@/components/MemoExplorer";
import { MemoExplorer, MemoExplorerDrawer } from "@/components/MemoExplorer";
import MobileHeader from "@/components/MobileHeader";
import { userServiceClient } from "@/connect";
import { useLayout } from "@/contexts/LayoutContext";
import useCurrentUser from "@/hooks/useCurrentUser";
import { useFilteredMemoStats } from "@/hooks/useFilteredMemoStats";
import useMediaQuery from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { Routes } from "@/router";

const ARCHIVED_ROUTE = "/archived";
const PROFILE_ROUTE = "/u/:username";
const MAIN_CONTENT_CLASS_NAME = "w-full min-h-full min-w-0 flex-1";

const MainLayout = () => {
  const md = useMediaQuery("md");
  const location = useLocation();
  const currentUser = useCurrentUser();
  const { layout } = useLayout();
  const [profileUserName, setProfileUserName] = useState<string | undefined>();

  // Determine context based on current route
  const context: MemoExplorerContext = useMemo(() => {
    if (location.pathname === Routes.HOME) return "home";
    if (location.pathname === Routes.EXPLORE) return "explore";
    if (matchPath(ARCHIVED_ROUTE, location.pathname)) return "archived";
    if (matchPath(PROFILE_ROUTE, location.pathname)) return "profile";
    return "home"; // fallback
  }, [location.pathname]);

  // Extract username from URL for profile context
  useEffect(() => {
    const match = matchPath(PROFILE_ROUTE, location.pathname);
    if (match && context === "profile") {
      const username = match.params.username;
      if (username) {
        // Fetch or get user to obtain the canonical user name (e.g., "users/steven")
        // Note: User stats will be fetched by useFilteredMemoStats
        userServiceClient
          .getUser({ name: `users/${username}` })
          .then((user) => {
            setProfileUserName(user.name);
          })
          .catch((error) => {
            console.error("Failed to fetch profile user:", error);
            setProfileUserName(undefined);
          });
      }
    } else {
      setProfileUserName(undefined);
    }
  }, [location.pathname, context]);

  // Determine which user name to use for per-user stats.
  // - home: current user's stats
  // - profile: viewed user's stats
  // - archived/explore: no user scope (each handled differently inside the hook)
  const statsUserName = useMemo(() => {
    if (context === "home") return currentUser?.name;
    if (context === "profile") return profileUserName;
    return undefined;
  }, [context, currentUser, profileUserName]);

  const { statistics, tags } = useFilteredMemoStats({ userName: statsUserName, context });
  const memoExplorerProps = { context, statisticsData: statistics, tagCount: tags };
  const sidebarOnRight = layout.sidebarPosition === "right";

  // Desktop only: cap the main column so the main content + sidebar center
  // as a whole in the row, with equal blank space on both sides. The content
  // column is the wider of the editor / memo-list widths on home, and the
  // default max-w-2xl (672px) on other pages; +32px covers the inner
  // container's horizontal padding (24px outer + 8px on the sidebar side).
  const contentColumnWidth = context === "home" ? Math.max(layout.editorWidth, layout.memoListWidth) : 672;
  const mainContentMaxWidth = contentColumnWidth + 32;

  // Desktop sidebar (search, calendar, shortcuts, tags). Rendered before the
  // main content when on the left, after it when on the right. No border on
  // either side: the divider line between the sidebar and the main content
  // was removed at the user's request.
  // Outer margin on the window-facing side: the main column's inner
  // container keeps a 24px padding (sm:px-6) on its outer side, so the
  // sidebar needs the same 24px on its outer side for the two red distances
  // (icon bar -> content edge, sidebar edge -> window edge) to be equal.
  // On the right this adds to the user's outer-margin setting; on the left
  // there is no such setting, so it is a flat 24px.
  const desktopExplorer = md && (
    <div
      className="sticky top-0 h-svh shrink-0 transition-all"
      style={{ width: layout.sidebarWidth, ...(sidebarOnRight ? { marginRight: layout.sidebarOuterMargin + 24 } : { marginLeft: 24 }) }}
    >
      <MemoExplorer className="px-3 py-6" {...memoExplorerProps} />
    </div>
  );

  return (
    <section
      className="@container w-full min-h-full flex flex-col justify-start items-center md:flex-row md:items-start md:justify-center"
      // Desktop only: gap between the sidebar and the main content. column-gap
      // has no effect in the mobile column layout, but gate on `md` anyway.
      // paddingLeft: 64 — measured on the live page, this section spans the
      // full window (the fixed icon bar does not offset it), so the group is
      // centered in the window and the blanks from the window edges are
      // equal. Adding 64 (the icon bar's width) on the left moves the
      // centering box to start at the icon bar's right edge, so the blanks
      // measured WITHOUT the icon bar — left from the bar's edge, right from
      // the window edge — are equal instead. (The icon bar itself stays.)
      style={md ? { columnGap: layout.sidebarGap, paddingLeft: 64 } : undefined}
    >
      {!md && (
        <MobileHeader>
          <MemoExplorerDrawer {...memoExplorerProps} />
        </MobileHeader>
      )}
      {!sidebarOnRight && desktopExplorer}
      {/* Desktop only: cap the width so the row centers as a whole; on
          mobile the column stays full-width. */}
      <div className={MAIN_CONTENT_CLASS_NAME} style={md ? { maxWidth: mainContentMaxWidth } : undefined}>
        {/* Tighten the padding on the side facing the sidebar (md and up,
            when the sidebar is visible) so the main content sits closer to it;
            the outer side keeps the roomier px-6. */}
        <div className={cn("w-full mx-auto px-4 sm:px-6 md:pt-6 pb-8", sidebarOnRight ? "md:pr-2" : "md:pl-2")}>
          <Outlet />
        </div>
      </div>
      {sidebarOnRight && desktopExplorer}
    </section>
  );
};

export default MainLayout;
