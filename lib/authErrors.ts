// Turns Supabase sign-in and sign-up errors into plain words.
// TODO: wording. WORDING.md has nothing for sign-in or sign-up errors yet.

type AuthLikeError = { code?: string; message?: string; status?: number } | null;

export function plainAuthError(error: AuthLikeError): string {
  if (!error) return "";
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login")) {
    return "That email and password don't match. Check them and try again.";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("already registered")
  ) {
    return "That email already has an account. Sign in instead.";
  }
  if (code === "weak_password" || message.includes("password should")) {
    return "That password is too short. Use at least 6 characters.";
  }
  if (code === "email_address_invalid" || message.includes("invalid format")) {
    return "That email address doesn't look right. Check it and try again.";
  }
  if (code === "email_not_confirmed") {
    return "This email hasn't been confirmed yet.";
  }
  if (code.startsWith("over_") || error.status === 429) {
    return "Too many tries. Wait a minute and try again.";
  }
  if (code === "signup_disabled") {
    return "New accounts can't be made right now.";
  }
  if (message.includes("fetch") || message.includes("network")) {
    return "We couldn't reach the server. Check your internet and try again.";
  }
  return "Something didn't work. Try again.";
}
