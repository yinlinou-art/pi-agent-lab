import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { summarizeMessages } from "../../src/context-stats.mjs";

type ContextSummary = ReturnType<typeof summarizeMessages>;

const formatCounts = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([role, count]) => `${role}: ${count}`)
    .join(", ");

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
      const usageText = usage?.tokens == null
        ? "Token 使用量：暂不可用"
        : `Token 使用量：${usage.tokens}${usage.contextWindow ? ` / ${usage.contextWindow}` : ""}${usage.percent != null ? ` (${usage.percent}%)` : ""}`;

      ctx.ui.notify(
        [
          `消息数量：${formatCounts(latestSummary.messageCountByRole)}`,
          `文本字符：${formatCharacters(latestSummary.charactersByRole)}`,
          `总文本字符：${latestSummary.totalCharacters}`,
          usageText,
        ].join("\n"),
        "info",
      );
    },
  });
}
