/**
 * Active Forms Cache Service
 * Stores and manages active leadgen form IDs found by campaign monitoring
 * Used by lead fetching to get leads from all active forms only
 */

interface ActiveForm {
  formId: string;
  formName: string;
  accountId: string;
  accountName: string;
  campaignId?: string;
  campaignName?: string;
  lastChecked: Date;
  status: 'active' | 'inactive';
}

export class ActiveFormsCacheService {
  private static activeForms: Map<string, ActiveForm> = new Map();
  private static readonly CACHE_EXPIRY_MINUTES = 20; // Forms expire after 20 minutes

  /**
   * Add or update an active form in the cache
   */
  static addActiveForm(formData: {
    formId: string;
    formName: string;
    accountId: string;
    accountName: string;
    campaignId?: string;
    campaignName?: string;
  }): void {
    const activeForm: ActiveForm = {
      ...formData,
      lastChecked: new Date(),
      status: 'active'
    };

    this.activeForms.set(formData.formId, activeForm);
    console.log(`✅ Added active form to cache: ${formData.formName} (${formData.formId})`);
  }

  /**
   * Get all currently active forms
   */
  static getActiveForms(): ActiveForm[] {
    this.cleanExpiredForms();
    return Array.from(this.activeForms.values()).filter(form => form.status === 'active');
  }

  /**
   * Get active form IDs only
   */
  static getActiveFormIds(): string[] {
    return this.getActiveForms().map(form => form.formId);
  }

  /**
   * Check if a form is active
   */
  static isFormActive(formId: string): boolean {
    const form = this.activeForms.get(formId);
    if (!form) return false;
    
    this.cleanExpiredForms();
    return form.status === 'active' && this.isFormNotExpired(form);
  }

  /**
   * Mark a form as inactive
   */
  static markFormInactive(formId: string): void {
    const form = this.activeForms.get(formId);
    if (form) {
      form.status = 'inactive';
      form.lastChecked = new Date();
      console.log(`⚠️ Marked form as inactive: ${form.formName} (${formId})`);
    }
  }

  /**
   * Clear all cached forms
   */
  static clearCache(): void {
    this.activeForms.clear();
    console.log('🧹 Cleared active forms cache');
  }

  /**
   * Get cache statistics
   */
  static getCacheStats(): {
    totalForms: number;
    activeForms: number;
    inactiveForms: number;
    expiredForms: number;
  } {
    this.cleanExpiredForms();
    
    const forms = Array.from(this.activeForms.values());
    const activeForms = forms.filter(form => form.status === 'active');
    const inactiveForms = forms.filter(form => form.status === 'inactive');
    const expiredForms = forms.filter(form => this.isFormExpired(form));

    return {
      totalForms: forms.length,
      activeForms: activeForms.length,
      inactiveForms: inactiveForms.length,
      expiredForms: expiredForms.length
    };
  }

  /**
   * Clean up expired forms from cache
   */
  private static cleanExpiredForms(): void {
    const now = new Date();
    const expiredForms: string[] = [];

    for (const [formId, form] of this.activeForms.entries()) {
      if (this.isFormExpired(form)) {
        expiredForms.push(formId);
      }
    }

    expiredForms.forEach(formId => {
      this.activeForms.delete(formId);
    });

    if (expiredForms.length > 0) {
      console.log(`🧹 Cleaned ${expiredForms.length} expired forms from cache`);
    }
  }

  /**
   * Check if a form is expired
   */
  private static isFormExpired(form: ActiveForm): boolean {
    const now = new Date();
    const expiryTime = new Date(form.lastChecked.getTime() + (this.CACHE_EXPIRY_MINUTES * 60 * 1000));
    return now > expiryTime;
  }

  /**
   * Check if a form is not expired
   */
  private static isFormNotExpired(form: ActiveForm): boolean {
    return !this.isFormExpired(form);
  }

  /**
   * Log current cache status
   */
  static logCacheStatus(): void {
    const stats = this.getCacheStats();
    console.log('\n' + '─'.repeat(50));
    console.log('📊 ACTIVE FORMS CACHE STATUS');
    console.log('─'.repeat(50));
    console.log(`📋 Total Forms: ${stats.totalForms}`);
    console.log(`✅ Active Forms: ${stats.activeForms}`);
    console.log(`⚠️  Inactive Forms: ${stats.inactiveForms}`);
    console.log(`⏰ Expired Forms: ${stats.expiredForms}`);
    console.log(`🕒 Last Updated: ${new Date().toLocaleString()}`);
    
    if (stats.activeForms > 0) {
      console.log('\n🎯 Currently Active Forms:');
      this.getActiveForms().forEach((form, index) => {
        console.log(`   ${index + 1}. ${form.formName} (${form.formId})`);
        console.log(`      Account: ${form.accountName}`);
        console.log(`      Campaign: ${form.campaignName}`);
        console.log(`      Last Checked: ${form.lastChecked.toLocaleString()}`);
      });
    } else {
      console.log('\n⚠️  No active forms in cache');
      console.log('💡 This means no leads will be fetched until forms are detected');
    }
    console.log('─'.repeat(50));
  }
}
