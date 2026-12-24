import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { type Transporter } from "nodemailer";

export interface SmtpStatus {
  configured: boolean;
  missingKeys: string[];
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  getStatus(): SmtpStatus {
    const required = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"];
    const missingKeys = required.filter(
      (key) => !(this.config.get<string>(key) ?? "").trim(),
    );
    return {
      configured: missingKeys.length === 0,
      missingKeys,
    };
  }

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;
    const host = this.config.getOrThrow<string>("SMTP_HOST").trim();
    const port = Number(this.config.get<string | number>("SMTP_PORT") ?? 587);
    const secureRaw = String(this.config.get<string | boolean>("SMTP_SECURE") ?? "").toLowerCase();
    const secure = secureRaw === "true" || secureRaw === "1" || port === 465;
    const user = this.config.getOrThrow<string>("SMTP_USER").trim();
    const pass = this.config.getOrThrow<string>("SMTP_PASS");

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    return this.transporter;
  }

  async sendPasswordResetEmail(
    recipientEmail: string,
    resetUrl: string,
    expiresMinutes: number,
  ): Promise<void> {
    const status = this.getStatus();
    if (!status.configured) {
      throw new Error(
        `SMTP delivery is not configured (missing: ${status.missingKeys.join(", ")}).`,
      );
    }

    const from = this.config.getOrThrow<string>("SMTP_FROM").trim();
    const transporter = this.getTransporter();

    await transporter.sendMail({
      from,
      to: recipientEmail,
      subject: "Pak Euro Links — Password Reset Request",
      text: [
        "We received a request to reset your Pak Euro Links Management System password.",
        "",
        `Use this link within ${expiresMinutes} minutes to set a new password:`,
        resetUrl,
        "",
        "If you did not request a password reset, you can safely ignore this email.",
      ].join("\n"),
    });

    this.logger.log(
      JSON.stringify({ event: "mail.password_reset.sent" }),
    );
  }
}
