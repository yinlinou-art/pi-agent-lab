import { isPathWithinRoot, resolveSafeReadPath } from "./pi-session.mjs";
import { realpath } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";

const DANGEROUS_COMMAND_PREFIXES = [
  "rm -rf",
  "sudo",
  "chmod",
  "chown",
  "mkfs",
  "dd if=",
  "shutdown",
  "reboot",
];

function isDangerousCommand(command) {
  const normalized = command.trim().toLowerCase();
  return DANGEROUS_COMMAND_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function shortPath(inputPath) {
  if (typeof inputPath !== "string" || inputPath === "") return "(未提供路径)";
  return inputPath.length > 80 ? `${inputPath.slice(0, 77)}...` : inputPath;
}

async function isProjectPath(cwd, inputPath) {
  if (typeof inputPath !== "string" || inputPath === "") return false;
  try {
    const resolved = await resolveSafeReadPath(cwd, inputPath);
    return isPathWithinRoot(cwd, resolved);
  } catch {
    // 文件可能尚不存在（新建文件）：校验父目录在项目内，且解析后的父目录仍在项目内
    try {
      const rootPath = await realpath(cwd);
      const requestedAbsolutePath = isAbsolute(inputPath)
        ? resolve(inputPath)
        : resolve(rootPath, inputPath);
      const parentPath = await realpath(dirname(requestedAbsolutePath));
      return isPathWithinRoot(rootPath, parentPath)
        && isPathWithinRoot(rootPath, requestedAbsolutePath);
    } catch {
      return false;
    }
  }
}

export async function classifyToolCall({ toolName, input, cwd }) {
  if (toolName === "read") {
    return { action: "allow", summary: `读取 ${shortPath(input?.path)}` };
  }

  if (toolName === "edit" || toolName === "write") {
    const pathOk = await isProjectPath(cwd, input?.path);
    if (!pathOk) {
      return {
        action: "deny",
        reason: "只能修改当前项目目录中的文件",
        summary: `${toolName} ${shortPath(input?.path)}`,
      };
    }
    return {
      action: "confirm",
      summary: `${toolName === "edit" ? "修改" : "写入"} ${shortPath(input?.path)}`,
    };
  }

  if (toolName === "bash") {
    const command = input?.command;
    if (typeof command !== "string" || command.trim() === "") {
      return { action: "deny", reason: "命令内容缺失", summary: "bash (命令缺失)" };
    }
    if (isDangerousCommand(command)) {
      return {
        action: "deny",
        reason: "命令包含高风险操作，已被直接阻止",
        summary: `bash ${shortPath(command)}`,
      };
    }
    return { action: "confirm", summary: `bash ${shortPath(command)}` };
  }

  return { action: "deny", reason: "工具不在允许范围内", summary: `${toolName}` };
}
