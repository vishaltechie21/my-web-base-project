import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function Support() {
  const [activeTab, setActiveTab] = useState<'faq' | 'contact'>('faq')

  return (
    <div className="min-h-screen bg-neutral-50">
      <div className="mx-auto w-full max-w-7xl px-4 py-10">
        {/* Back link */}
        <div className="mb-4">
          <Link to="/login" className="inline-flex items-center text-primary hover:text-primary-dark transition-colors">
            <i className="fas fa-arrow-left mr-2"></i>
            Back to Login
          </Link>
        </div>

        {/* Page header - match Dashboard */}
        <div className="mb-8">
          <div className="flex items-center mb-4">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-life-ring text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Support Center</h1>
              <p className="text-neutral-600 text-lg">How can we help you today?</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-background-secondary rounded-lg shadow-lg border">
          <div className="px-6 pt-6">
            <div className="flex border-b border-neutral-200">
              <button
                onClick={() => setActiveTab('faq')}
                className={`px-6 py-3 font-medium transition-colors ${activeTab === 'faq' ? 'border-b-2 border-primary text-primary' : 'text-neutral-500 hover:text-neutral-700'}`}
              >
                <i className="fas fa-question-circle mr-2"></i>
                FAQs
              </button>
              <button
                onClick={() => setActiveTab('contact')}
                className={`px-6 py-3 font-medium transition-colors ${activeTab === 'contact' ? 'border-b-2 border-primary text-primary' : 'text-neutral-500 hover:text-neutral-700'}`}
              >
                <i className="fas fa-envelope mr-2"></i>
                Contact Us
              </button>
            </div>
          </div>

          <div className="p-6">
            {/* FAQ Content */}
            {activeTab === 'faq' && (
              <div className="grid grid-cols-1 gap-4">
                {[
                  {
                    icon: 'fas fa-user-circle',
                    title: 'How do I create an account?',
                    body: 'Accounts on RushClick CRM are created by your organization administrator. If you need access, please contact your administrator or our support team.'
                  },
                  {
                    icon: 'fas fa-key',
                    title: 'I forgot my password. How do I reset it?',
                    body: "If you've forgotten your password, contact your organization administrator or email support@rushclick.com for secure assistance."
                  },
                  {
                    icon: 'fas fa-users',
                    title: 'How do I manage my team members?',
                    body: 'Organization administrators can create managers and agents. Use the User Management section to manage your team.'
                  },
                  {
                    icon: 'fas fa-chart-line',
                    title: 'How do I import leads into the system?',
                    body: 'Go to Leads → Import Leads and upload a CSV in the required format.'
                  },
                  {
                    icon: 'fas fa-plug',
                    title: 'What integrations are available?',
                    body: 'Google Ads, Meta Ads, LinkedIn Ads, and X (Twitter) Ads can be configured from Integrations.'
                  },
                  {
                    icon: 'fas fa-shield-alt',
                    title: 'Is my data secure?',
                    body: 'Yes. We use encryption, secure data centers, and MFA; data is encrypted in transit and at rest.'
                  }
                ].map((item, idx) => (
                  <div key={idx} className="bg-neutral-50 border border-neutral-200 rounded-lg p-6">
                    <h3 className="text-lg font-semibold text-neutral-900 mb-3 flex items-center">
                      <i className={`${item.icon} text-primary mr-3`}></i>
                      {item.title}
                    </h3>
                    <p className="text-neutral-600 leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Contact Content */}
            {activeTab === 'contact' && (
              <div className="space-y-6">
                <div className="bg-primary-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-neutral-900 mb-3 flex items-center">
                    <i className="fas fa-headset text-primary mr-3"></i>
                    Get in Touch
                  </h3>
                  <p className="text-neutral-600 leading-relaxed">Our support team is here to help.</p>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="border border-neutral-200 rounded-lg p-6">
                    <div className="flex items-center mb-4">
                      <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center mr-4">
                        <i className="fas fa-envelope text-primary"></i>
                      </div>
                      <h4 className="font-semibold text-neutral-900">Email Support</h4>
                    </div>
                    <p className="text-neutral-600 mb-3">We typically respond within 24 hours.</p>
                    <a href="mailto:support@rushclick.com" className="text-primary hover:text-primary-dark font-medium">support@rushclick.com</a>
                  </div>

                  <div className="border border-neutral-200 rounded-lg p-6">
                    <div className="flex items-center mb-4">
                      <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center mr-4">
                        <i className="fas fa-phone text-success"></i>
                      </div>
                      <h4 className="font-semibold text-neutral-900">Phone Support</h4>
                    </div>
                    <p className="text-neutral-600 mb-3">Business hours: 9 AM - 6 PM IST</p>
                    <a href="tel:+91XXXXXXXXXX" className="text-success hover:text-success-dark font-medium">+91 XXX XXX XXXX</a>
                  </div>

                  <div className="border border-neutral-200 rounded-lg p-6">
                    <div className="flex items-center mb-4">
                      <div className="w-12 h-12 bg-info-light rounded-full flex items-center justify-center mr-4">
                        <i className="fas fa-comments text-info"></i>
                      </div>
                      <h4 className="font-semibold text-neutral-900">Live Chat</h4>
                    </div>
                    <p className="text-neutral-600 mb-3">Mon-Fri, 9 AM - 6 PM IST</p>
                    <p className="text-neutral-500 text-sm">Start a chat from your dashboard.</p>
                  </div>

                  <div className="border border-neutral-200 rounded-lg p-6">
                    <div className="flex items-center mb-4">
                      <div className="w-12 h-12 bg-warning-light rounded-full flex items-center justify-center mr-4">
                        <i className="fas fa-bug text-warning"></i>
                      </div>
                      <h4 className="font-semibold text-neutral-900">Report an Issue</h4>
                    </div>
                    <p className="text-neutral-600 mb-3">Found a bug or have a feature request?</p>
                    <a href="mailto:bugs@rushclick.com" className="text-warning hover:text-warning-dark font-medium">bugs@rushclick.com</a>
                  </div>
                </div>

                <div className="bg-neutral-50 rounded-lg p-6">
                  <h4 className="font-semibold text-neutral-900 mb-3">Support Hours</h4>
                  <div className="text-neutral-600 space-y-1">
                    <p><strong>Monday - Friday:</strong> 9:00 AM - 6:00 PM IST</p>
                    <p><strong>Saturday - Sunday:</strong> Closed</p>
                    <p className="text-sm text-neutral-500 mt-2">We typically respond within 24 hours during business days.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

