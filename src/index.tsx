import { render } from "solid-js/web";
import { ensureTemporal } from "./lib/dates";
import { App } from "./App";
import "./styles/app.css";

async function bootstrap() {
  await ensureTemporal();
  const root = document.getElementById("root");
  if (root) {
    render(() => <App />, root);
  }
}

void bootstrap();
