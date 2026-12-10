import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { ScratchpadView } from "@/components/scratchpad/ScratchpadView";
import "./app.css";

export default definePluginApp((app) => {
  app.slots.experimental_tab({
    context: { kind: "thread" },
    availability: "fixed",
    id: "scratchpad",
    title: "Scratchpad",
    icon: "NotebookPen",
    tooltip: "Thread scratchpad",
    layout: "flush",
    component: ({ threadId }) => <ScratchpadView threadId={threadId} />,
  });
});
