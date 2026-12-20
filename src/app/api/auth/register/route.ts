import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function translateCreateUserError(message: string): {
  status: number;
  error: string;
} {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("already been registered") ||
    normalized.includes("already exists") ||
    normalized.includes("user already registered")
  ) {
    return {
      status: 409,
      error: "Email này đã được đăng ký. Vui lòng sử dụng email khác hoặc đăng nhập.",
    };
  }
  if (normalized.includes("password")) {
    return {
      status: 400,
      error: "Mật khẩu không hợp lệ. Vui lòng chọn mật khẩu mạnh hơn (tối thiểu 6 ký tự).",
    };
  }
  return {
    status: 500,
    error: `Không thể tạo tài khoản: ${message}`,
  };
}

export async function POST(request: Request) {
  try {
    let body: { email?: unknown; password?: unknown; inviteCode?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const inviteCode =
      typeof body.inviteCode === "string" ? body.inviteCode : "";

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Địa chỉ email không đúng định dạng." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Mật khẩu phải có ít nhất 6 ký tự." },
        { status: 400 }
      );
    }

    const expectedInviteCode = process.env.INVITE_CODE;
    if (!expectedInviteCode) {
      return NextResponse.json(
        { error: "Hệ thống chưa cấu hình mã mời (INVITE_CODE)." },
        { status: 500 }
      );
    }

    if (inviteCode !== expectedInviteCode) {
      return NextResponse.json(
        { error: "Mã mời không chính xác" },
        { status: 403 }
      );
    }

    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      const translated = translateCreateUserError(error.message);
      return NextResponse.json(
        { error: translated.error },
        { status: translated.status }
      );
    }

    return NextResponse.json(
      {
        message: "Đăng ký tài khoản thành công.",
        user: { id: data.user.id, email: data.user.email },
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi hệ thống.";
    return NextResponse.json(
      { error: `Lỗi hệ thống: ${message}` },
      { status: 500 }
    );
  }
}
