const roleLabels = {
  system: "系统消息",
  user: "用户消息",
  assistant: "助手消息",
  toolResult: "工具结果",
  unknown: "其他消息",
};

export const characterLabels = {
  system: "系统文本",
  user: "用户文本",
  assistant: "助手文本",
  toolResult: "工具文本",
  unknown: "其他文本",
};

export function formatRoleCounts(counts, labels = roleLabels) {
  return Object.entries(counts)
    .map(([role, count]) => `${labels[role] ?? labels.unknown}: ${count}`)
    .join("，");
}

export function formatUsage(usage) {
  if (usage?.tokens == null) return "Token 使用量: 暂不可用";

  const tokens = usage.tokens.toLocaleString("en-US");
  const contextWindow = usage.contextWindow ? ` / ${usage.contextWindow.toLocaleString("en-US")}` : "";
  const percent = usage.percent == null ? "" : `（${usage.percent.toFixed(2)}%）`;
  return `Token 使用量: ${tokens}${contextWindow}${percent}`;
}

const compactionReasonLabels = {
  manual: "手动",
  threshold: "达到阈值",
  overflow: "上下文溢出",
};

export function formatCompactionStats(stats) {
  const reason = compactionReasonLabels[stats.reason] ?? stats.reason;
  const tokensBefore = stats.tokensBefore.toLocaleString("en-US");
  const tokensAfter = stats.tokensAfter == null ? "暂不可用" : stats.tokensAfter.toLocaleString("en-US");
  const tokenReduction = stats.tokensAfter == null
    ? "暂不可用"
    : `${(stats.tokensBefore - stats.tokensAfter).toLocaleString("en-US")}（${(((stats.tokensBefore - stats.tokensAfter) / stats.tokensBefore) * 100).toFixed(2)}%）`;

  return [
    `最近一次压缩：${stats.status === "success" ? "成功" : "失败"}`,
    `触发原因：${reason}`,
    `压缩耗时：${(stats.durationMs / 1000).toFixed(2)} 秒`,
    `压缩前 Token：${tokensBefore}`,
    `压缩后 Token：${tokensAfter}`,
    `Token 减少：${tokenReduction}`,
  ];
}
export function buildDiagnosis(summary, usage) {
  if (summary.totalCharacters === 0) {
    return ["上下文判断：暂时没有可分析的文本。"];
  }

  const [dominantRole, dominantCharacters] = Object.entries(summary.charactersByRole)
    .sort(([, left], [, right]) => right - left)[0];
  const dominantLabel = roleLabels[dominantRole] ?? roleLabels.unknown;
  const dominantPercent = ((dominantCharacters / summary.totalCharacters) * 100).toFixed(2);
  const usageLine = usage?.percent == null || usage.percent < 20
    ? "上下文状态：当前占用较低，距离自动压缩还有空间。"
    : usage.percent < 80
      ? "上下文状态：已经有一定占用，可以开始关注增长速度。"
      : "上下文状态：占用较高，接近需要压缩的阶段。";
  const suggestion = dominantRole === "toolResult"
    ? "建议：优先检查工具输出是否过长或重复。"
    : "建议：继续观察主要内容是否持续增长。";

  return [
    usageLine,
    `主要占用：${dominantLabel}，占已统计文本的 ${dominantPercent}%。`,
    suggestion,
  ];
}

const textLength = (content) => {
  if (typeof content === "string") return content.length;
  if (!Array.isArray(content)) return 0;

  return content.reduce((total, part) => {
    if (part && part.type === "text" && typeof part.text === "string") {
      return total + part.text.length;
    }
    return total;
  }, 0);
};

export function summarizeMessages(messages) {
  const messageCountByRole = {};
  const charactersByRole = {};

  for (const message of messages) {
    const role = typeof message?.role === "string" ? message.role : "unknown";
    messageCountByRole[role] = (messageCountByRole[role] ?? 0) + 1;
    charactersByRole[role] = (charactersByRole[role] ?? 0) + textLength(message?.content);
  }

  return {
    messageCountByRole,
    charactersByRole,
    totalCharacters: Object.values(charactersByRole).reduce((total, count) => total + count, 0),
  };
}
