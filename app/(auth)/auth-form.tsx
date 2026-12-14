"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { rememberInviteFromUrl } from "../../lib/invite";
import { ThemeToggle } from "../../components/common/theme-toggle";
import { getLang, translate, useLanguage, type TranslationKey } from "../../lib/i18n";

type AuthMode = "login" | "register";
type FieldErrors = {
  email?: string;
  password?: string;
  confirmPassword?: string;
  fullName?: string;
};

export function AuthForm({ mode }: { mode: AuthMode }) {
  const isRegister = mode === "register";
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { lang, setLang, t } = useLanguage();
  // 送出表單是非同步流程，這裡永遠取得「當下」的語言
  const tn = (key: TranslationKey, params?: Record<string, string | number>) => translate(getLang(), key, params);

  // 從邀請連結被導到登入頁時，先記住邀請碼
  useEffect(() => { rememberInviteFromUrl(); }, []);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    const formData = new FormData(event.currentTarget);
    const fullName = String(formData.get("fullName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const nextErrors: FieldErrors = {};

    if (isRegister && !fullName) {
      nextErrors.fullName = tn("auth.errName");
    }

    if (!email) {
      nextErrors.email = tn("auth.errEmail");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = tn("auth.errEmailFormat");
    }

    if (!password) {
      nextErrors.password = tn("auth.errPassword");
    } else if (isRegister && password.length < 8) {
      nextErrors.password = tn("auth.errPasswordLen");
    }

    if (isRegister && !confirmPassword) {
      nextErrors.confirmPassword = tn("auth.errConfirm");
    } else if (isRegister && password !== confirmPassword) {
      nextErrors.confirmPassword = tn("auth.errMismatch");
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (isRegister) {
        const supabase = createClient();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) {
          setNotice(error.message.includes("already registered") ? tn("auth.emailTaken") : tn("auth.registerFail", { msg: error.message }));
          return;
        }
        // 註冊成功後清除目前瀏覽器的登入狀態，讓使用者回到登入頁自行登入。
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) {
          setNotice(tn("auth.signOutFail", { msg: signOutError.message }));
          return;
        }
        window.location.assign("/login?registered=1");
        return;
      }

      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === "email_not_confirmed") {
          setNotice(tn("auth.notConfirmed"));
        } else if (error.code === "invalid_credentials") {
          setNotice(tn("auth.badCredentials"));
        } else {
          setNotice(tn("auth.unavailable"));
        }
        return;
      }

      window.location.assign(new URL("/", window.location.href));
    } catch {
      setNotice(tn("auth.unavailable"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="lang-switch auth-lang-switch" role="group" aria-label={t("lang.switch")}>
        <button type="button" lang="zh-Hant" aria-pressed={lang === "zh"} className={lang === "zh" ? "is-selected" : ""} onClick={() => setLang("zh")}>中文</button>
        <button type="button" lang="en" aria-pressed={lang === "en"} className={lang === "en" ? "is-selected" : ""} onClick={() => setLang("en")}>EN</button>
      </div>
      <ThemeToggle />
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="auth-brand" href="/" aria-label={t("brand.home")}>
          <span className="auth-brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 21V10a6 6 0 0 1 12 0v11" /><path d="M3.5 21h17" /><path d="M12 4.2v1.6M9.2 14h.01M12 8.5l.6 1.2 1.3.2-.95.9.25 1.3L12 11.5l-1.2.6.25-1.3-.95-.9 1.3-.2.6-1.2Z" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name"><em>Room of</em>Requirement</span>
            <small className="brand-sub">{t("brand.sub")}</small>
          </span>
        </Link>

        <p className="auth-eyebrow">{t("auth.eyebrow")}</p>
        <h1 id="auth-title">{isRegister ? t("auth.registerTitle") : t("auth.loginTitle")}</h1>
        <p className="auth-description">
          {isRegister ? t("auth.registerDesc") : t("auth.loginDesc")}
        </p>

        <form className="auth-form" noValidate onSubmit={submitForm}>
          {isRegister && (
            <label className="auth-field" htmlFor="fullName">
              {t("auth.fullName")}
              <input
                autoComplete="name"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "full-name-error" : undefined}
                id="fullName"
                name="fullName"
                placeholder={t("auth.fullNamePh")}
                type="text"
              />
              {errors.fullName && <span className="auth-error" id="full-name-error">{errors.fullName}</span>}
            </label>
          )}

          <label className="auth-field" htmlFor="email">
            {t("auth.email")}
            <input
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "email-error" : undefined}
              id="email"
              name="email"
              placeholder="name@example.com"
              type="email"
            />
            {errors.email && <span className="auth-error" id="email-error">{errors.email}</span>}
          </label>

          <label className="auth-field" htmlFor="password">
            {t("auth.password")}
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "password-error" : undefined}
              id="password"
              name="password"
              placeholder={isRegister ? t("auth.passwordPhRegister") : t("auth.passwordPhLogin")}
              type="password"
            />
            {errors.password && <span className="auth-error" id="password-error">{errors.password}</span>}
          </label>

          {isRegister && (
            <label className="auth-field" htmlFor="confirmPassword">
              {t("auth.confirmPassword")}
              <input
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined}
                id="confirmPassword"
                name="confirmPassword"
                placeholder={t("auth.confirmPasswordPh")}
                type="password"
              />
              {errors.confirmPassword && (
                <span className="auth-error" id="confirm-password-error">
                  {errors.confirmPassword}
                </span>
              )}
            </label>
          )}

          <button className="auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? (isRegister ? t("auth.busyRegister") : t("auth.busyLogin")) : isRegister ? t("auth.submitRegister") : t("auth.submitLogin")}
          </button>
        </form>

        <p className="auth-notice" role="status" aria-live="polite">
          {notice}
        </p>

        <p className="auth-switch">
          {isRegister ? t("auth.haveAccount") : t("auth.noAccount")}{" "}
          <Link href={isRegister ? "/login" : "/register"}>
            {isRegister ? t("auth.goLogin") : t("auth.goRegister")}
          </Link>
        </p>

        <Link className="auth-calendar-link" href="/">
          {t("auth.backToCalendar")}
        </Link>
      </section>
    </main>
  );
}