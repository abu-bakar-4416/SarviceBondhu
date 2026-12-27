import type { ServerAuthConfig } from './env.ts';
import type { OtpPurpose } from './otpProof.ts';
import { maskMobile } from './phone.ts';

export interface SendOtpSmsParams {
  toLocalMobile: string;
  toE164: string;
  otpCode: string;
  purpose: OtpPurpose;
  ttlMinutes: number;
  correlationId: string;
}

export interface SmsDeliveryResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface SmsProviderAdapter {
  readonly name: string;
  sendOtpSms(params: SendOtpSmsParams): Promise<SmsDeliveryResult>;
}

export class SmsDeliveryError extends Error {
  readonly provider: string;
  constructor(provider: string, message: string) {
    super(message);
    this.name = 'SmsDeliveryError';
    this.provider = provider;
  }
}

function buildSmsMessage(params: SendOtpSmsParams): string {
  const actionLabel =
    params.purpose === 'owner_registration'
      ? 'shop registration'
      : params.purpose === 'staff_invitation'
        ? 'staff invitation'
        : 'password reset';

  return `ServiceBondhu: Your ${actionLabel} verification code is ${params.otpCode}. Valid for ${params.ttlMinutes} minutes. Do not share this code with anyone.`;
}

/**
 * Local-only simulated adapter. Refuses execution in production and NEVER logs raw OTP codes.
 */
class ConsoleMockSmsAdapter implements SmsProviderAdapter {
  readonly name = 'console';
  private readonly isProduction: boolean;

  constructor(isProduction: boolean) {
    this.isProduction = isProduction;
  }

  async sendOtpSms(params: SendOtpSmsParams): Promise<SmsDeliveryResult> {
    if (this.isProduction) {
      throw new SmsDeliveryError(
        this.name,
        'Mock SMS adapter is strictly prohibited in production.'
      );
    }

    // Intentionally omit otpCode from logs so OTPs are never exposed in stdout/log aggregators.
    console.info(
      JSON.stringify({
        event: 'sms_mock_dispatched',
        correlationId: params.correlationId,
        purpose: params.purpose,
        recipient: maskMobile(params.toLocalMobile),
        ttlMinutes: params.ttlMinutes,
      })
    );

    return {
      delivered: true,
      provider: this.name,
      messageId: `mock-${params.correlationId}`,
    };
  }
}

/**
 * Provider-independent HTTP JSON adapter suitable for any SMS gateway or local test sink.
 */
class GenericHttpSmsAdapter implements SmsProviderAdapter {
  readonly name: string;
  private readonly config: ServerAuthConfig;

  constructor(name: string, config: ServerAuthConfig) {
    this.name = name;
    this.config = config;
  }

  async sendOtpSms(params: SendOtpSmsParams): Promise<SmsDeliveryResult> {
    if (this.config.isProduction && !this.config.smsGatewayUrl.startsWith('https://')) {
      throw new SmsDeliveryError(this.name, 'SMS gateway URL must use HTTPS in production.');
    }
    if (!this.config.smsGatewayUrl) {
      throw new SmsDeliveryError(
        this.name,
        'SMS_GATEWAY_URL (or SMS_WEBHOOK_URL) must be configured for HTTP SMS delivery.'
      );
    }

    const message = buildSmsMessage(params);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Correlation-Id': params.correlationId,
    };

    if (this.config.smsGatewayApiKey) {
      const prefix = this.config.smsGatewayAuthScheme
        ? `${this.config.smsGatewayAuthScheme} `
        : '';
      headers[this.config.smsGatewayAuthHeader] = `${prefix}${this.config.smsGatewayApiKey}`;
    }

    if (this.config.smsWebhookSecret) {
      headers['X-SMS-Webhook-Secret'] = this.config.smsWebhookSecret;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.smsTimeoutMs);

    try {
      const response = await fetch(this.config.smsGatewayUrl, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          correlationId: params.correlationId,
          senderId: this.config.smsSenderId,
          to: params.toE164,
          localMobile: params.toLocalMobile,
          purpose: params.purpose,
          ttlMinutes: params.ttlMinutes,
          message,
        }),
      });

      if (!response.ok) {
        const bodyPreview = (await response.text()).slice(0, 200);
        throw new SmsDeliveryError(
          this.name,
          `SMS gateway returned HTTP ${response.status}: ${bodyPreview || 'Unknown error'}`
        );
      }

      let messageId: string | undefined;
      try {
        const json = await response.json();
        if (json && typeof json.messageId === 'string') {
          messageId = json.messageId;
        }
      } catch {
        // Non-JSON 2xx responses are valid for generic HTTP gateways
      }

      return {
        delivered: true,
        provider: this.name,
        messageId: messageId ?? `${this.name}-${params.correlationId}`,
      };
    } catch (error) {
      if (error instanceof SmsDeliveryError) {
        throw error;
      }
      const messageText = error instanceof Error ? error.message : 'Network error';
      throw new SmsDeliveryError(this.name, `SMS delivery failed: ${messageText}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createSmsAdapter(config: ServerAuthConfig): SmsProviderAdapter {
  switch (config.smsProvider) {
    case 'console':
    case 'mock':
      return new ConsoleMockSmsAdapter(config.isProduction);
    case 'webhook':
    case 'generic_http':
      return new GenericHttpSmsAdapter(config.smsProvider, config);
    default:
      throw new SmsDeliveryError(
        config.smsProvider,
        `Unsupported SMS_PROVIDER "${config.smsProvider}". Configure "console" (local only) or "webhook"/"generic_http".`
      );
  }
}
