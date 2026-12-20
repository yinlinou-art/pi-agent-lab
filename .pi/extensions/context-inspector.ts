import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  buildDiagnosis,
  characterLabels,
  formatCompactionStats,
  formatRoleCounts,
  formatUsage,
  summarizeMessages,
} from "../../src/context-stats.mjs";

type ContextSummary = ReturnType<typeof summarizeMessages>;
type CompactionStats = {
  status: "success" | "failed";
  reason: string;
  durationMs: number;
  tokensBefore: number;
  tokensAfter: number | null;
};

export default function contextInspector(pi: ExtensionAPI) {
  let latestSummary: ContextSummary | undefined;
  let latestCompaction: CompactionStats | undefined;
  let compactionStartedAt: { timestamp: number; reason: string; tokensBefore: number } | undefined;

  pi.on("context_with_system", (event) => {
    latestSummary = summarizeMessages(event.messages);
  });

  pi.on("session_before_compact", (event) => {
    compactionStartedAt = {
      timestamp: Date.now(),
      reason: event.reason,
      tokensBefore: event.preparation.tokensBefore,
    };
  });

  pi.on("session_compact", (event, ctx) => {
    const started = compactionStartedAt;
    if (!started) return;

    latestCompaction = {
      status: "success",
      reason: event.reason,
      durationMs: Date.now() - started.timestamp,
      tokensBefore: event.compactionEntry.tokensBefore ?? started.tokensBefore,
      tokensAfter: ctx.getContextUsage()?.tokens ?? null,
    };
    compactionStartedAt = undefined;
  });

  pi.on("session_compact_failed", (event) => {
    const started = compactionStartedAt;
    if (!started) return;

    latestCompaction = {
      status: "failed",
      reason: event.reason,
      durationMs: Date.now() - started.timestamp,
      tokensBefore: started.tokensBefore,
      tokensAfter: null,
    };
    compactionStartedAt = undefined;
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
          `文本字符：${formatRoleCounts(latestSummary.charactersByRole, characterLabels)}`,
          `总文本字符：${latestSummary.totalCharacters.toLocaleString("en-US")}`,
          formatUsage(usage),
          ...buildDiagnosis(latestSummary, usage),
        ].join("\n"),
        "info",
      );
    },
  });

  pi.registerCommand("compact-stats", {
    description: "Show the latest compaction statistics",
    handler: async (_args, ctx) => {
      if (!latestCompaction) {
        ctx.ui.notify("还没有记录到上下文压缩，请先执行 /compact 或等待自动压缩。", "info");
        return;
      }

      ctx.ui.notify(formatCompactionStats(latestCompaction).join("\n"), "info");
    },
  });
}
