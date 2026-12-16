import type { Component } from "svelte";
import type { CmsDashboardState } from "../states/cmsState.svelte.js";

export interface DashboardSettingsPanelProps {
  cms: CmsDashboardState;
}

declare const DashboardSettingsPanel: Component<DashboardSettingsPanelProps>;
export default DashboardSettingsPanel;
