import nodemailer from 'nodemailer'

export type SmtpConfig = {
  host: string
  port: number
  user: string
  password: string
  from: string
}

/**
 * Local development fallback when SMTP is not configured: prints the reset link
 * to the server log so the forgot/reset password flow can be exercised locally.
 * Enabled only by explicit configuration (see server.ts).
 */
export function createConsoleMailer(): (email: string, resetUrl: string) => Promise<void> {
  return async (email: string, resetUrl: string) => {
    console.warn(`[dev mailer] Password reset for ${email}: ${resetUrl}`)
  }
}

export type PasswordResetSender = (email: string, resetUrl: string) => Promise<void>

/**
 * SMTP wins when configured; otherwise reset links are logged only when the developer
 * explicitly opts in with DEV_RESET_LINK_LOG=true. With neither, password reset is disabled.
 */
export function selectPasswordResetSender(
  config: { smtp: SmtpConfig | null; devResetLinkLog: boolean },
  factories: { smtp: (smtp: SmtpConfig) => PasswordResetSender; console: () => PasswordResetSender } = {
    smtp: createMailer,
    console: createConsoleMailer,
  },
): PasswordResetSender | undefined {
  if (config.smtp) return factories.smtp(config.smtp)
  return config.devResetLinkLog ? factories.console() : undefined
}

export function createMailer(config: SmtpConfig) {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.password },
  })
  return async (email: string, resetUrl: string) => {
    await transport.sendMail({
      from: config.from,
      to: email,
      subject: 'Atur ulang kata sandi Replate',
      text: `Buka tautan ini untuk mengatur ulang kata sandi Anda (berlaku 30 menit): ${resetUrl}`,
    })
  }
}
