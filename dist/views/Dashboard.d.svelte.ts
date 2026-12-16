import type { Component } from "svelte";
import type { WeBlogCmsThemeConfig, WeBlogRepoConfig } from "../core/types.js";
import type { CmsSiteThemeChoice } from "../states/cmsState.svelte.js";

/** Dashboard コンポーネントが受け取る Props */
export interface WeBlogDashboardProps {
  repoConfig?: WeBlogRepoConfig;
  initialTheme?: Partial<WeBlogCmsThemeConfig>;
  siteThemePath?: string;
  availableSiteThemes?: readonly CmsSiteThemeChoice[];
}

declare const Dashboard: Component<WeBlogDashboardProps>;
export default Dashboard;
