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
