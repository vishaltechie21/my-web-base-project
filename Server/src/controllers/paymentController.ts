import { Request, Response } from 'express';
import { SubscriptionService } from '../services/subscriptionService.js';
import { supabase } from '../config/database.js';

export class PaymentController {
  /**
   * Create an order/subscription session for Cashfree
   */
  static async createOrder(req: Request, res: Response) {
    const { planId, userId } = req.body as { planId: string; userId: string };

    if (!planId || !userId) {
      return res.status(400).json({ success: false, message: 'Plan ID and User ID are required' });
    }

    try {
      // Fetch plan details
      const { data: plan, error: planError } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('id', planId)
        .single();

      if (planError || !plan) {
        console.error('Plan Error:', planError);
        return res.status(404).json({ success: false, message: 'Plan not found' });
      }

      const { data: user, error: userError } = await supabase
        .from('profiles') // Assuming profiles table stores user info
        .select('email, phone, full_name')
        .eq('id', userId)
        .single();

      if (userError) {
        console.warn('User lookup error (using fallback):', userError.message);
      }

      // If user details missing, provide fallback to avoid blocking payment
      const customerEmail = user?.email || 'customer@vishray.com';
      const customerPhone = user?.phone || '9999999999';

      const orderData = await SubscriptionService.createCashfreeOrder({
        amount: plan.price,
        customerId: userId,
        customerEmail,
        customerPhone,
        customerName: user?.full_name || 'Valued Customer',
        planId: planId
      });

      return res.json({
        success: true,
        orderId: orderData.order_id,
        paymentSessionId: orderData.payment_session_id
      });
    } catch (error: unknown) {
      console.error('Create Order Controller Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, message: errorMessage });
    }
  }

  /**
   * Verify payment status and activate subscription
   */
  static async verifyPayment(req: Request, res: Response) {
    const { orderId } = req.body as { orderId: string };

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Order ID is required' });
    }

    try {
      const result = await SubscriptionService.verifyCashfreePayment(orderId);
      
      if (result.status === 'PAID') {
        // Activate the subscription in our database
        await SubscriptionService.activateSubscription(orderId);
        
        // Generate Invoice
        const invoice = await SubscriptionService.generateInvoice(orderId);

        return res.json({ 
          success: true, 
          message: 'Payment verified and subscription activated',
          invoiceId: (invoice as { id: string }).id 
        });
      }

      return res.status(400).json({ success: false, message: `Payment status: ${result.status}` });
    } catch (error: unknown) {
      console.error('Verify Payment Controller Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, message: errorMessage });
    }
  }

  /**
   * Get Active Subscription
   */
  static async getActiveSubscription(req: Request, res: Response) {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }
    try {
      const sub = await SubscriptionService.getUserActiveSubscription(userId);
      return res.json({ success: true, data: sub });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, message: errorMessage });
    }
  }

  /**
   * Plan Upgrade/Downgrade
   */
  static async changePlan(req: Request, res: Response) {
    const { userId, newPlanId } = req.body as { userId: string; newPlanId: string };
    try {
      const result = await SubscriptionService.upgradeDowngradePlan(userId, newPlanId);
      return res.json({ success: true, data: result });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, message: errorMessage });
    }
  }
}
