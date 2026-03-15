import "./style.css";
import { workerDefine } from "./worker-define.ts";

workerDefine(
  "my-element",
  new URL("./worker/my-element.worker.ts", import.meta.url),
  { observedAttributes: ["name"] },
);
