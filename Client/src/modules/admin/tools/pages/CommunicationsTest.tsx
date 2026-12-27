import { useState, useEffect } from 'react';
import { useProfile } from '@shared/hooks/useProfile';
import { EmailService } from '@admin/tools/api/emailService';
import { NotificationService } from '@shared/api/notificationService';
import Swal from 'sweetalert2';

export default function CommunicationsTest() {
  const { data: profile } = useProfile();
  
  // Email State
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('Test Email from Vishray CRM');
  const [emailBody, setEmailBody] = useState('<p>Hello,</p><p>This is a <strong>test email</strong> sent from the Vishray CRM Communication Tools page.</p>');
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ success: boolean; message?: string; error?: string } | null>(null);

  // Browser Notification State
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [notificationTitle, setNotificationTitle] = useState('Vishray CRM Alert');
  const [notificationBody, setNotificationBody] = useState('This is a test browser notification!');

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const handleRequestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      void Swal.fire('Error', 'This browser does not support desktop notifications', 'error');
      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    
    if (permission === 'granted') {
      void Swal.fire('Success', 'Notification permission granted!', 'success');
    } else if (permission === 'denied') {
      void Swal.fire('Permission Denied', 'Please enable notifications from browser settings to test this feature.', 'warning');
    }
  };

  const handleSendBrowserNotification = () => {
    if (notificationPermission !== 'granted') {
      void Swal.fire('Permission Required', 'Please request and grant notification permission first.', 'info');
      return;
    }

    try {
      new Notification(notificationTitle, {
        body: notificationBody,
        icon: '/icons/icon-192.png', // Assuming a logo exists
      });
    } catch (error) {
      console.error('Failed to show notification:', error);
      void Swal.fire('Error', 'Failed to trigger notification', 'error');
    }
  };

  const handleSendTestEmail = async () => {
    if (!emailTo) {
      void Swal.fire('Input Required', 'Please enter a recipient email address.', 'warning');
      return;
    }

    setEmailLoading(true);
    setEmailStatus(null);

    try {
      const response = await EmailService.sendEmail({
        to: emailTo,
        subject: emailSubject,
        html: emailBody
      });

      if (response.success) {
        setEmailStatus({ success: true, message: 'Email sent successfully!' });
        void Swal.fire('Success', `Email sent to ${emailTo}`, 'success');
      } else {
        setEmailStatus({ success: false, error: response.error });
        void Swal.fire('Error', response.error || 'Failed to send email', 'error');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setEmailStatus({ success: false, error: errorMessage });
      void Swal.fire('Error', errorMessage, 'error');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleSendDealWonNotification = async () => {
    if (!profile?.id) return;

    try {
      void Swal.fire({
        title: 'Sending Deal Won...',
        text: 'Simulating a Closed Won deal notification',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      // Import notifyDealWon dynamically or ensure it's imported at top
      // For simplicity in this test, we'll use the service directly with the type
      await NotificationService.createNotification({
        user_id: profile.id,
        title: 'Deal Won! 🎉',
        body: `Congratulations! Deal for "Test Lead" has been CLOSED WON!`,
        type: 'deal_won',
        priority: 'urgent',
        channels: ['in_app', 'push', 'email'],
        metadata: {
          lead_name: 'Test Lead',
          final_value: 1000000,
          timestamp: new Date().toISOString()
        }
      });
      
      void Swal.fire({
        icon: 'success',
        title: 'Deal Won Alert Sent',
        text: 'A real-time toast should appear now.',
      });
    } catch {
      void Swal.fire('Error', 'Failed to create deal won notification', 'error');
    }
  };

  const handleSendSystemNotification = async () => {
    if (!profile?.id) return;

    try {
      void Swal.fire({
        title: 'Sending...',
        text: 'Creating system notification and triggering webhook',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      await NotificationService.createNotification({
        user_id: profile.id,
        title: 'Real-time System Alert',
        body: 'This is a test notification to verify socket and browser push connectivity.',
        type: 'system_alert',
        priority: 'high',
        channels: ['in_app', 'push', 'email'],
        metadata: {
          test: true,
          timestamp: new Date().toISOString()
        }
      });
      
      void Swal.fire({
        icon: 'success',
        title: 'Notification Sent',
        text: 'Check your screen for any toast notifications.',
      });
    } catch {
      void Swal.fire('Error', 'Failed to create system notification', 'error');
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-tools text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Communication Tools</h1>
            <p className="text-neutral-600 text-lg">
              Test and configure email and browser notifications for your CRM.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Browser Notification Section */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-bell w-5 h-5 mr-2 text-neutral-600"></i>
              Browser Notifications
            </h2>
          </div>
          
          <div className="space-y-6 flex-1">
            <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-lg border border-neutral-100">
              <div>
                <p className="text-sm font-medium text-neutral-700">Permission Status</p>
                <p className={`text-xs ${
                  notificationPermission === 'granted' ? 'text-success' : 
                  notificationPermission === 'denied' ? 'text-error' : 'text-warning'
                } font-bold uppercase`}>
                  {notificationPermission}
                </p>
              </div>
              <button
                onClick={handleRequestNotificationPermission}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors text-sm font-medium"
              >
                Request Permission
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Notification Title</label>
                <input
                  type="text"
                  value={notificationTitle}
                  onChange={(e) => setNotificationTitle(e.target.value)}
                  className="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  placeholder="Enter title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Notification Body</label>
                <textarea
                  value={notificationBody}
                  onChange={(e) => setNotificationBody(e.target.value)}
                  className="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all h-24"
                  placeholder="Enter notification message"
                />
              </div>
              <div className="flex flex-col gap-4">
                <button
                  onClick={handleSendBrowserNotification}
                  disabled={notificationPermission !== 'granted'}
                  className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium flex items-center justify-center gap-2"
                >
                  <i className="fas fa-paper-plane"></i>
                  Send Browser Push
                </button>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={handleSendDealWonNotification}
                    className="px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning-dark transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <i className="fas fa-trophy"></i>
                    Test Deal Won Alert
                  </button>
                  <button
                    onClick={handleSendSystemNotification}
                    className="px-4 py-2 border border-primary text-primary-700 rounded-lg hover:bg-primary/10 transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <i className="fas fa-server"></i>
                    Test System Alert
                  </button>
                </div>
              </div>
              <p className="text-xs text-neutral-500 italic mt-2">
                Note: Webhook test will create a notification in the database, which triggers both email and browser push if the backend processor is running.
              </p>
            </div>
          </div>
        </div>

        {/* Email Testing Section */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-envelope w-5 h-5 mr-2 text-neutral-600"></i>
              Email Test (SendGrid)
            </h2>
          </div>

          <div className="space-y-4 flex-1">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Recipient Email</label>
              <input
                type="email"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                className="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                placeholder="target@example.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Subject</label>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                placeholder="Email subject"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">HTML Content</label>
              <textarea
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all h-32 font-mono text-sm"
                placeholder="<h1>Hello</h1>"
              />
            </div>

            {emailStatus && (
              <div className={`p-4 rounded-lg border ${emailStatus.success ? 'bg-success/10 border-success text-success-dark' : 'bg-error/10 border-error text-error-dark'}`}>
                <p className="text-sm font-medium">
                  {emailStatus.success ? emailStatus.message : `Error: ${emailStatus.error}`}
                </p>
              </div>
            )}

            <button
              onClick={handleSendTestEmail}
              disabled={emailLoading}
              className="w-full px-4 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all font-bold flex items-center justify-center gap-2 shadow-md"
            >
              {emailLoading ? (
                <>
                  <i className="fas fa-circle-notch fa-spin"></i>
                  Sending...
                </>
              ) : (
                <>
                  <i className="fas fa-envelope"></i>
                  Send Test Email
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
