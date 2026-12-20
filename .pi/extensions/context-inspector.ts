import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { buildDiagnosis, formatRoleCounts, formatUsage, summarizeMessages } from "../../src/context-stats.mjs";

type ContextSummary = ReturnType<typeof summarizeMessages>;

const formatCharacters = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([role, count]) => `${role}: ${count}`)
    .join(", ");

export default function contextInspector(pi: ExtensionAPI) {
  let latestSummary: ContextSummary | undefined;

  pi.on("context_with_system", (event) => {
    latestSummary = summarizeMessages(event.messages);
  });

  pi.registerCommand("context-stats", {
    description: "Show the latest model context statistics",
    handler: async (_args, ctx) => {
      if (!latestSummary) {
        ctx.ui.notify("还没有捕获到模型上下文，请先发送一条消息。", "info");
        return;
      }

      const usage = ctx.getContextUsage();

      ctx.ui.notify(
        [
          `消息数量：${formatRoleCounts(latestSummary.messageCountByRole)}`,
          `文本字符：${formatRoleCounts(latestSummary.charactersByRole)}`,
          `总文本字符：${latestSummary.totalCharacters.toLocaleString("en-US")}`,
          formatUsage(usage),
          ...buildDiagnosis(latestSummary, usage),
        ].join("\n"),
        "info",
      );
    },
  });
}
