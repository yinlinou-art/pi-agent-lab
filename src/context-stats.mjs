const roleLabels = {
  system: "系统消息",
  user: "用户消息",
  assistant: "助手消息",
  toolResult: "工具结果",
  unknown: "其他消息",
};

export function formatRoleCounts(counts) {
  return Object.entries(counts)
    .map(([role, count]) => `${roleLabels[role] ?? roleLabels.unknown}: ${count}`)
    .join("，");
}

export function formatUsage(usage) {
  if (usage?.tokens == null) return "Token 使用量: 暂不可用";

  const tokens = usage.tokens.toLocaleString("en-US");
  const contextWindow = usage.contextWindow ? ` / ${usage.contextWindow.toLocaleString("en-US")}` : "";
  const percent = usage.percent == null ? "" : `（${usage.percent.toFixed(2)}%）`;
  return `Token 使用量: ${tokens}${contextWindow}${percent}`;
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
