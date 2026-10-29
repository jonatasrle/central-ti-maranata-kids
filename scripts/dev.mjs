import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
const args = process.argv.slice(2),
  i = args.indexOf("--port");
// The preview host may pass Vite-style flags. Only forward supported Next flags.
const port = i >= 0 ? args[i + 1] : "3000";
if (!/^\d+$/.test(port)) throw new Error("Porta inválida.");
const command =
  args.includes("--strictPort") && existsSync(".next/BUILD_ID")
    ? "start"
    : "dev";
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    command,
    "--hostname",
    "0.0.0.0",
    "--port",
    port,
  ],
  { stdio: "inherit", env: process.env },
);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
