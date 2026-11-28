import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET() {
  try {
    const statusPath = join(
      process.cwd(),
      "logs",
      "bot-worker-status.json"
    );

    const contents = await readFile(statusPath, "utf8");
    const status = JSON.parse(contents.replace(/^\uFEFF/, ""));

    return NextResponse.json(status, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    console.error("Automation status read error:", error);

    return NextResponse.json(
      {
        status: "Unavailable",
        error: "Automation status file could not be read.",
      },
      { status: 503 }
    );
  }
}