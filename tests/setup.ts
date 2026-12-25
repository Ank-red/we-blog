import { registerSvelteRunesTestLoader } from "@ankred/toolkit-dev/testing";
import { compileModule } from "svelte/compiler";

registerSvelteRunesTestLoader(compileModule);
