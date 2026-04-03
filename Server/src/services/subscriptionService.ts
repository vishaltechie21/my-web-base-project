import axios from 'axios';
import { supabase } from '../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const CASHFREE_APP_ID = process.env.CASHFREE_APP_ID;
const CASHFREE_SECRET_KEY = process.env.CASHFREE_SECRET_KEY;
const CASHFREE_ENV = process.env.CASHFREE_ENV || 'SANDBOX';

const CF_BASE_URL = CASHFREE_ENV === 'PROD' 
  ? 'https://api.cashfree.com/pg' 
  : 'https://sandbox.cashfree.com/pg';

export interface CashfreeOrderResponse {
  order_id: string;
  payment_session_id: string;
  order_status: string;
}

export interface CashfreeVerifyResponse {
  status: string;
  data: unknown;
}

export class SubscriptionService {
  /**
   * 1. Cashfree Integration: Create Order
   */
  static async createCashfreeOrder(data: {
    amount: number;
    customerId: string;
    customerEmail: string;
    customerPhone: string;
    customerName: string;
    planId: string;
  }): Promise<CashfreeOrderResponse> {
    const orderId = `SUB_${Date.now()}_${data.customerId.split('-')[0]}`;
    
    try {
      const response = await axios.post(
        `${CF_BASE_URL}/orders`,
        {
          order_id: orderId,
          order_amount: data.amount,
          order_currency: 'INR',
          customer_details: {
            customer_id: data.customerId,
            customer_email: data.customerEmail,
            customer_phone: data.customerPhone,
            customer_name: data.customerName,
          },
          order_meta: {
            // This is used for backend notification
            notify_url: `${process.env.BACKEND_URL}/api/payments/webhook`,
          },
          order_note: `Subscription for plan ${data.planId}`,
        },
        {
          headers: {
            'x-client-id': CASHFREE_APP_ID,
            'x-client-secret': CASHFREE_SECRET_KEY,
            'x-api-version': '2023-08-01',
          },
        }
      );

      // Create a pending subscription record using available columns from migration 104
      await supabase.from('user_subscriptions').insert({
        user_id: data.customerId,
        plan_id: data.planId,
        status: 'pending',
        payment_reference: orderId, // Use this for Cashfree order ID
        payment_status: 'pending'
      });

      return response.data;
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as any;
        console.error('Cashfree Create Order Error:', axiosError.response?.data || axiosError.message);
        throw new Error(`Cashfree Error: ${axiosError.response?.data?.message || 'Failed to create order'}`);
      }
      throw error;
    }
  }

  /**
   * 2. Cashfree Integration: Verify Payment
   */
  static async verifyCashfreePayment(orderId: string): Promise<CashfreeVerifyResponse> {
    try {
      const response = await axios.get(
        `${CF_BASE_URL}/orders/${orderId}`,
        {
          headers: {
            'x-client-id': CASHFREE_APP_ID,
            'x-client-secret': CASHFREE_SECRET_KEY,
            'x-api-version': '2023-08-01',
          },
        }
      );
      return {
        status: response.data.order_status, // PAID, ACTIVE, EXPIRED, etc.
        data: response.data
      };
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as any;
        console.error('Cashfree Verify Order Error:', axiosError.response?.data || axiosError.message);
      }
      throw new Error('Failed to verify payment with Cashfree');
    }
  }

  /**
   * 3. Business Logic: Activate Subscription
   */
  static async activateSubscription(orderId: string) {
    // Fetch the pending subscription
    const { data: sub, error: subError } = await supabase
      .from('user_subscriptions')
      .select('*, plan:subscription_plans(*)')
      .eq('payment_reference', orderId)
      .single();

    if (subError || !sub) throw new Error('Subscription record not found');

    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + (sub.plan?.duration_days || 30));

    const { error: updateError } = await supabase
      .from('user_subscriptions')
      .update({
        status: 'active',
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        payment_status: 'completed'
      })
      .eq('id', sub.id);

    if (updateError) throw new Error('Failed to update subscription status');

    // Deactivate any previous active subscriptions for this user
    await supabase
      .from('user_subscriptions')
      .update({ status: 'inactive' })
      .eq('user_id', sub.user_id)
      .neq('id', sub.id)
      .eq('status', 'active');

    return sub;
  }

  /**
   * 4. Business Logic: Plan Expiry Check (for Cron)
   */
  static async checkExpiry() {
    const now = new Date().toISOString();
    
    // Find active subscriptions where end_date <= now
    const { data: expiredSubs, error } = await supabase
      .from('user_subscriptions')
      .select('*')
      .eq('status', 'active')
      .lte('end_date', now);

    if (error) {
      console.error('Expiry Check Error:', error);
      return;
    }

    for (const sub of expiredSubs) {
      await supabase
        .from('user_subscriptions')
        .update({ status: 'expired' })
        .eq('id', sub.id);
      
      console.log(`Subscription ${sub.id} for user ${sub.user_id} has EXPIRED.`);
    }
  }

  /**
   * 5. Business Logic: Auto-Renewal Reminders (for Cron)
   */
  static async sendRenewalReminders() {
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);
    const dateStr = threeDaysFromNow.toISOString().split('T')[0];

    // In migration 104, 'users' is the probable profile table reference
    const { data: soonToExpire, error } = await supabase
      .from('user_subscriptions')
      .select('*, user:users(email)')
      .eq('status', 'active')
      .ilike('end_date', `${dateStr}%`);

    if (error) return;

    for (const sub of soonToExpire) {
      console.log(`Sending renewal reminder to ${sub.user?.email}`);
    }
  }

  /**
   * 6. Business Logic: Upgrade / Downgrade Plans
   */
  static async upgradeDowngradePlan(userId: string, newPlanId: string) {
    const { data: currentSub } = await this.getUserActiveSubscription(userId);
    return {
      message: 'Redirecting to checkout for the new plan',
      currentPlanId: currentSub?.plan_id,
      newPlanId: newPlanId
    };
  }

  /**
   * 7. Business Logic: Invoice Generation
   * (Returns data without storing in a separate table)
   */
  static async generateInvoice(orderId: string) {
    const { data: sub } = await supabase
      .from('user_subscriptions')
      .select('*, plan:subscription_plans(*), user:users(*)')
      .eq('payment_reference', orderId)
      .single();

    if (!sub) throw new Error('Subscription not found for invoice');

    return {
      id: uuidv4(),
      invoice_number: `INV-${Date.now()}`,
      order_id: orderId,
      user_id: sub.user_id,
      amount: sub.plan.price,
      plan_name: sub.plan.plan_name,
      customer_name: sub.user?.full_name,
      customer_email: sub.user?.email,
      date: new Date().toISOString(),
      status: 'paid'
    };
  }

  static async getUserActiveSubscription(userId: string) {
    return await supabase
      .from('user_subscriptions')
      .select('*, plan:subscription_plans(*)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();
  }
}
