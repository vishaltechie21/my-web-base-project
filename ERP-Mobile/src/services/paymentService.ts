import axios, { isAxiosError } from 'axios';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://your-backend-api.com';

export interface CreateOrderResponse {
  orderId: string;
  paymentSessionId: string;
  paymentUrl?: string; // Optional: Backend can return a direct checkout URL
}

export class PaymentService {
  /**
   * For Expo Go, we use WebBrowser to handle the payment.
   * We don't need native SDK initialization.
   */
  static initializeSDK(onVerify: (orderId: string) => void, onError: (error: unknown, orderId: string) => void) {
    // In Web flow, we check the status after the browser closes
    console.log('Payment Service: Web flow enabled (Expo Go Compatible)');
  }

  /**
   * Step 1: Create Order on Backend
   */
  static async createOrder(planId: string, userId: string): Promise<CreateOrderResponse> {
    try {
      const response = await axios.post(`${API_URL}/api/payments/create-order`, {
        planId,
        userId,
      });
      return response.data;
    } catch (error: unknown) {
      console.error('Create Order Error:', error);
      const errorMessage = isAxiosError(error) 
        ? (error.response?.data?.message || error.message) 
        : 'Failed to create payment order';
      throw new Error(errorMessage);
    }
  }

  /**
   * Flow: Hosted Web Checkout
   * This works in Expo Go because it uses the system browser.
   */
  static async startPayment(paymentSessionId: string, orderId: string) {
    try {
      // Construction of Hosted Checkout URL using the session ID
      // NOTE: For Cashfree, the session ID can be used to launch a hosted page:
      const checkoutUrl = `https://payments.cashfree.com/order/${orderId}#${paymentSessionId}`;
      
      // Open in system browser
      const result = await WebBrowser.openBrowserAsync(checkoutUrl);
      
      // Return the result to indicate browser closed
      return result;
    } catch (error: unknown) {
      Alert.alert('Payment Error', 'Could not open the payment gateway.');
      throw error;
    }
  }

  /**
   * Step 2: Verification
   */
  static async verifyPayment(orderId: string) {
    try {
      const response = await axios.post(`${API_URL}/api/payments/verify`, {
        orderId,
      });
      return response.data;
    } catch (error: unknown) {
      console.error('Verify Payment Error:', error);
      const errorMessage = isAxiosError(error) 
        ? (error.response?.data?.message || error.message) 
        : 'Payment verification failed';
      throw new Error(errorMessage);
    }
  }

  static removeCallbacks() {
    // No-op for web flow
  }
}
