import { NextRequest, NextResponse } from "next/server";
import {
  isEnvPasscodeLocked,
  requireApiAuth,
  updateStoredPasscode,
  verifyPasscode,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  if (isEnvPasscodeLocked()) {
    return NextResponse.json(
      { error: "当前使用环境变量 AUTH_PASSCODE 控制口令，请在环境变量中修改" },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as {
      currentPasscode?: string;
      newPasscode?: string;
    };

    if (!verifyPasscode(body.currentPasscode || "")) {
      return NextResponse.json({ error: "当前口令不正确" }, { status: 400 });
    }

    updateStoredPasscode(body.newPasscode || "");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "修改口令失败" },
      { status: 400 }
    );
  }
}
