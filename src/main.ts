import "./styles/main.scss";
import { BuilderEditor } from "./core/BuilderEditor";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("#app not found");

const editor = new BuilderEditor({ mount: app });

// Expose globally for debugging
(window as unknown as Record<string, unknown>).editor = editor;