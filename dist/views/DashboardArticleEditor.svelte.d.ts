import type { Component } from "svelte";
import type { CmsDashboardState } from "../states/cmsState.svelte.js";

export interface DashboardArticleEditorProps {
  cms: CmsDashboardState;
}

declare const DashboardArticleEditor: Component<DashboardArticleEditorProps>;
export default DashboardArticleEditor;
