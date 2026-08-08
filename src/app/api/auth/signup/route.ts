import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { createUser, createSession, isHttpsRequest, setSessionCookie } from "@/lib/auth";

const schema = z
  .object({
    email: z.string().email("Enter a valid email address."),
    password: z.string().min(8, "Password must be at least 8 characters."),
    confirmPassword: z.string().min(8, "Password must be at least 8 characters."),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const POST = withErrorHandling(async (req: Request) => {
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { email, password } = parsed.data;
  const user = await createUser(email, password);
  const token = await createSession(user.id);
  await setSessionCookie(token, isHttpsRequest(req));
  return NextResponse.json({ user: { id: user.id, email: user.email } }, { status: 201 });
});
