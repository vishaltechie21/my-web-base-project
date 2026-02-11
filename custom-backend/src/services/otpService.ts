import { supabase } from '../config/database.js';
import { emailService } from './emailService.js';

import { twilioService } from './twilioService.js';

export interface HoldEntry {
    name: string;
    till?: string | null;
    lead_id?: string;
    otp?: string;
    otp_expires_at?: string;
    otp_verified?: boolean;
}

export const IS_OTP = false;

export class OtpService {
    public static readonly isOTP = IS_OTP;

    /**
     * Generate an OTP and store it in the plot's hold_by JSON
     */
    async generatePlotOtp(plotIds: string[], leadId: string, userId: string): Promise<string> {
        const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 15); // Expire in 15 minutes

        const { data: user } = await supabase
            .from('users')
            .select('name')
            .eq('id', userId)
            .single();

        const userName = user?.name || 'Unknown Agent';

        // Update each plot with the OTP info in hold_by
        for (const plotId of plotIds) {
            const { data: plot } = await supabase
                .from('plots')
                .select('hold_by')
                .eq('id', plotId)
                .single();

            let holdEntries: HoldEntry[] = [];
            if (plot?.hold_by) {
                try {
                    const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by);
                    if (holdByStr.trim().startsWith('[')) {
                        holdEntries = JSON.parse(holdByStr);
                    } else if (typeof plot.hold_by === 'string' && plot.hold_by.trim()) {
                        const names = plot.hold_by.split(',').map((s: string) => s.trim()).filter(Boolean);
                        holdEntries = names.map((name: string) => ({ name, till: null }));
                    }
                } catch (e) {
                    console.error('Error parsing existing holds:', e);
                }
            }

            // Update or add entry for this lead/agent
            const existingIndex = holdEntries.findIndex(h => h.lead_id === leadId || h.name.toLowerCase() === userName.toLowerCase());

            const otpInfo = {
                otp: otpCode,
                otp_expires_at: expiresAt.toISOString(),
                otp_verified: false
            };

            if (existingIndex >= 0) {
                holdEntries[existingIndex] = {
                    ...holdEntries[existingIndex],
                    ...otpInfo,
                    name: userName, // Ensure name is correct
                    lead_id: leadId
                };
            } else {
                holdEntries.push({
                    name: userName,
                    till: null,
                    lead_id: leadId,
                    ...otpInfo
                });
            }

            await supabase
                .from('plots')
                .update({ hold_by: JSON.stringify(holdEntries) })
                .eq('id', plotId);
        }

        return otpCode;
    }

    /**
     * Verify OTP for a plot
     */
    async verifyPlotOtp(plotIds: string[], leadId: string, otpCode: string): Promise<boolean> {
        for (const plotId of plotIds) {
            const { data: plot } = await supabase
                .from('plots')
                .select('hold_by')
                .eq('id', plotId)
                .single();

            if (!plot?.hold_by) return false;

            let holdEntries: HoldEntry[] = [];
            try {
                const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by);
                holdEntries = JSON.parse(holdByStr);

            } catch (parseError) {
                console.error('Error parsing hold_by for OTP verification:', parseError);
                return false;
            }

            const entry = holdEntries.find(h => h.lead_id === leadId && h.otp === otpCode);
            if (!entry || !entry.otp_expires_at || new Date(entry.otp_expires_at) < new Date()) {
                return false;
            }

            // Mark as verified and clean up OTP
            entry.otp_verified = true;
            delete entry.otp;
            delete entry.otp_expires_at;

            await supabase
                .from('plots')
                .update({ hold_by: JSON.stringify(holdEntries) })
                .eq('id', plotId);
        }

        return true;
    }

    /**
     * Send OTP via Email
     */
    async sendOtp(userId: string, otpCode: string, action?: string, plotIds?: string[]): Promise<void> {
        const { data: user, error } = await supabase
            .from('users')
            .select('email, name, phone')
            .eq('id', userId)
            .single();

        if (error || !user) {
            throw new Error('User not found');
        }

        let unitDetails = '';
        if (plotIds && plotIds.length > 0) {
            const { data: plots, error: plotsError } = await supabase
                .from('plots')
                .select('id, plot_number, project_id, block_id')
                .in('id', plotIds);

            if (!plotsError && plots && plots.length > 0) {
                const projectIds = Array.from(
                    new Set(
                        plots
                            .map(p => p.project_id)
                            .filter((id: string | null) => !!id)
                    )
                ) as string[];

                const blockIds = Array.from(
                    new Set(
                        plots
                            .map(p => p.block_id)
                            .filter((id: string | null) => !!id)
                    )
                ) as string[];

                const projectNameMap = new Map<string, string>();
                if (projectIds.length > 0) {
                    const { data: projects } = await supabase
                        .from('projects')
                        .select('id, name')
                        .in('id', projectIds);

                    projects?.forEach(project => {
                        projectNameMap.set(project.id, project.name);
                    });
                }

                const blockNameMap = new Map<string, string>();
                if (blockIds.length > 0) {
                    const { data: blocks } = await supabase
                        .from('blocks')
                        .select('id, name')
                        .in('id', blockIds);

                    blocks?.forEach(block => {
                        blockNameMap.set(block.id, block.name);
                    });
                }

                unitDetails = plots.map(p => {
                    const projectName =
                        (p.project_id && projectNameMap.get(p.project_id)) || 'N/A';
                    const blockName =
                        (p.block_id && blockNameMap.get(p.block_id)) || 'N/A';
                    const unitNumber = p.plot_number || 'N/A';
                    return `Block ${blockName} - Unit ${unitNumber} (${projectName})`;
                }).join(', ');
            }
        }

        if (twilioService.isConfigured()) {
            const recipientPhones = ['7300733744', '9953005050', '8368231130'];
            let actionLabel = 'Verification';
            if (action === 'sold') actionLabel = 'Unit Sale';
            else if (action === 'registry') actionLabel = 'Registry';
            else if (action === 'strong_hold') actionLabel = 'Strong Hold';

            const unitInfo = unitDetails ? ` for ${unitDetails}` : '';
            const smsMessage = `Your Maxpine CRM OTP for ${actionLabel}${unitInfo} is: ${otpCode}. Requested by ${user.name}. Valid for 15 minutes.`;

            // Fire and forget SMS to not block the flow
            Promise.all(recipientPhones.map(phone => twilioService.sendSms(phone, smsMessage)))
                .catch(err => {
                    console.error('[OtpService] Failed to send SMS:', err);
                });
        }

        const recipientEmail = 'ajaykhati532@gmail.com'; // User requested this specific email

        let actionLabel = 'Strong Hold';
        if (action === 'sold') actionLabel = 'Unit Sale';
        if (action === 'registry') actionLabel = 'Registry';

        const subject = `${actionLabel} Verification OTP`;
        const unitText = unitDetails ? `\n\nUnit Details: ${unitDetails}` : '';
        const unitHtml = unitDetails ? `<p style="margin-top: 1rem; padding: 10px; background-color: #f3f4f6; border-radius: 6px; border-left: 4px solid #4F46E5;"><strong>Unit Details:</strong> ${unitDetails}</p>` : '';

        const message = `Hello ${user.name},\n\nYour OTP for ${actionLabel} verification is: ${otpCode}${unitText}\n\nRequested by: ${user.name}\n\nThis OTP will expire in 15 minutes.\n\nRegards,\nMaxpine CRM Team`;

        console.log(`[OtpService] 🔐 Generated OTP for ${user.name}: ${otpCode}`);

        try {
            await emailService.sendEmail({
                to: recipientEmail,
                subject: subject,
                text: message,
                html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; color: #374151;">
                        <div style="text-align: center; margin-bottom: 24px;">
                            <h2 style="color: #111827; margin: 0;">Verification Required</h2>
                        </div>
                        <p>Hello <strong>${user.name}</strong>,</p>
                        <p>You have requested a <strong>${actionLabel}</strong>. Please use the following OTP to verify this action:</p>
                        <p><strong>Requested by:</strong> ${user.name}</p>
                        <div style="text-align: center; margin: 30px 0; padding: 20px; background-color: #f9fafb; border-radius: 8px;">
                            <span style="font-size: 32px; font-weight: bold; color: #4F46E5; letter-spacing: 4px;">${otpCode}</span>
                        </div>
                        ${unitHtml}
                        <p style="color: #6b7280; font-size: 14px; margin-top: 24px;">This OTP is valid for 15 minutes and should not be shared with anyone.</p>
                        <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                            <p style="margin: 0; color: #9ca3af; font-size: 12px; text-align: center;">Regards,<br>Maxpine CRM Team</p>
                        </div>
                       </div>`
            });
        } catch (error) {
            console.error('[OtpService] Failed to send OTP email:', error);
            // Don't throw - allow flow to complete so developer can use console-logged OTP
        }
    }
}

export const otpService = new OtpService();
