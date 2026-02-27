import "./styles/main.scss";
import { renderLayout } from "./layout";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("app not found");

app.innerHTML = renderLayout({
  title: "Projet TS",
  content: `<p>Structure prête.</p>`
});