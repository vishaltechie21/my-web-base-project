import dotenv from "dotenv";
dotenv.config();
import axios from 'axios';

type TwilioResponseData = Record<string, string | number | boolean | null | object | undefined>;

export class TwilioService {
    private accountSid: string;
    private authToken: string;
    private fromNumber: string;

    constructor() {
        this.accountSid = process.env.TWILIO_ACCOUNT_SID || '';
        this.authToken = process.env.TWILIO_AUTH_TOKEN || '';
        this.fromNumber = process.env.TWILIO_PHONE_NUMBER || '';
    }

    /**
     * Send SMS via Twilio API
     */
    async sendSms(to: string, message: string): Promise<TwilioResponseData | null> {
        if (!this.isConfigured()) {
            console.warn('Twilio credentials not configured. Skipping SMS.');
            return null;
        }

        try {
            // Clean phone number (must be in E.164 format for Twilio)
            let cleanedTo = to.replace(/[^\d+]/g, '');
            if (!cleanedTo.startsWith('+')) {
                // Default to +91 if no country code provided and it's a 10 digit number
                if (cleanedTo.length === 10) {
                    cleanedTo = '+91' + cleanedTo;
                } else {
                    // You might want to handle other country codes or require full format
                    console.warn(`Phone number ${to} may not be in E.164 format.`);
                }
            }

            console.log(`[TwilioService] Sending SMS to ${cleanedTo}...`);

            const auth = Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');

            const params = new URLSearchParams();
            params.append('To', cleanedTo);
            params.append('From', this.fromNumber);
            params.append('Body', message);

            const response = await axios.post<TwilioResponseData>(
                `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
                params,
                {
                    headers: {
                        'Authorization': `Basic ${auth}`,
                        'Content-Type': 'application/x-www-form-urlencoded'
                    }
                }
            );

            console.log(`[TwilioService] SMS sent successfully: ${response.data.sid}`);
            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: TwilioResponseData }; message?: string };
            const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
            const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
            console.error('[TwilioService] Error sending SMS:', responseData || message);
            // We don't throw to prevent blocking the OTP flow if SMS fails but Email works
            return null;
        }
    }

    isConfigured(): boolean {
        return !!(this.accountSid && this.authToken && this.fromNumber);
    }
}

export const twilioService = new TwilioService();
