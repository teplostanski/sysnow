#!/usr/bin/env bun
import { readFile, statfs } from "node:fs/promises";
import { arch, cpus, hostname, release, uptime } from "node:os";

const color = process.stdout.isTTY && !Object.hasOwn(process.env, "NO_COLOR") && process.env.TERM !== "dumb";
const paint = (value: string, code: string) => color ? `\x1b[${code}m${value}\x1b[0m` : value;
const clean = (value: string) => value.replace(/[\x00-\x1f\x7f-\x9f]/g, "");
const muted = (value: string) => paint(value, "2");
const accent = (value: string) => paint(value, "36");
const bytes = (value: number) => {
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  const index = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1) : 0;
  return `${(value / 1024 ** index).toFixed(index > 0 ? 1 : 0)} ${units[index]}`;
};
const row = (label: string, value: string) => console.log(`  ${muted(label.padEnd(14))} ${value}`);
const section = (title: string) => console.log(`\n  ${accent(title)}`);
const usage = (label: string, total: number, used: number, available: number) => {
  section(label);
  if (total === 0) {
    row("Status", "not configured");
    row("Total", bytes(0));
    return;
  }
  const ratio = Math.max(0, Math.min(1, used / total));
  const filled = Math.round(ratio * 24);
  console.log(`  ${paint("━".repeat(filled), ratio > 0.9 ? "31" : "36")}${muted("─".repeat(24 - filled))} ${Math.round(ratio * 100)}%`);
  row("Total", bytes(total));
  row("Used", bytes(used));
  row("Available", bytes(available));
};

const readDistro = async () => {
  const source = await readFile("/etc/os-release", "utf8")
    .catch(() => readFile("/usr/lib/os-release", "utf8"))
    .catch(() => "");
  return Object.fromEntries(source.split("\n").flatMap((line) => {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (!match) return [];
    const raw = match[2]!;
    const value = raw.startsWith('"') && raw.endsWith('"')
      ? raw.slice(1, -1).replace(/\\(["\\$`])/g, "$1")
      : raw.startsWith("'") && raw.endsWith("'") ? raw.slice(1, -1) : raw;
    return [[match[1]!, clean(value)]];
  }));
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("sysnow: Linux system overview\n\nUsage: bun run start\n\n  --help, -h   Show help\n\nNO_COLOR=1 disables colors. Disk: filesystem mounted at /.");
    return;
  }
  if (args.length) throw new Error(`Unknown argument: ${clean(args[0]!)}`);
  if (process.platform !== "linux") throw new Error("This prototype supports Linux only.");

  const [distro, memorySource, disk] = await Promise.all([
    readDistro(),
    readFile("/proc/meminfo", "utf8"),
    statfs("/"),
  ]);
  const memory = Object.fromEntries([...memorySource.matchAll(/^(\w+):\s+(\d+) kB$/gm)]
    .map((match) => [match[1]!, Number(match[2]) * 1024]));
  const memTotal = memory.MemTotal;
  const memAvailable = memory.MemAvailable;
  const swapTotal = memory.SwapTotal;
  const swapFree = memory.SwapFree;
  if ([memTotal, memAvailable, swapTotal, swapFree].some((value) => value === undefined)) {
    throw new Error("Could not read memory information from /proc/meminfo.");
  }
  const processors = cpus();
  const minutes = Math.floor(uptime() / 60);
  const days = Math.floor(minutes / 1440);

  console.log(`\n  ${paint("sysnow", "1;36")} ${muted("/ system overview")}`);
  section("System");
  row("Distribution", distro.PRETTY_NAME || distro.NAME || "Linux");
  row("Version", distro.VERSION_ID || distro.VERSION || (distro.BUILD_ID ? `build ${distro.BUILD_ID}` : "not specified"));
  row("Kernel", clean(release()));
  row("Architecture", arch());
  row("Hostname", clean(hostname()));
  row("Uptime", `${days ? `${days}d ` : ""}${Math.floor(minutes % 1440 / 60)}h ${minutes % 60}m`);
  section("CPU");
  row("Model", clean(processors[0]?.model || "unknown"));
  row("Logical CPUs", String(processors.length));
  usage("Disk /", disk.blocks * disk.bsize, (disk.blocks - disk.bfree) * disk.bsize, disk.bavail * disk.bsize);
  usage("RAM", memTotal!, memTotal! - memAvailable!, memAvailable!);
  usage("Swap", swapTotal!, swapTotal! - swapFree!, swapFree!);
  console.log();
};

main().catch((error: unknown) => {
  console.error(`sysnow: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
