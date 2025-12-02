import { Link } from 'react-router-dom'

export default function PrivacyPolicy() {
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
              <i className="fas fa-shield-alt text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Privacy Policy</h1>
              <p className="text-neutral-600 text-lg">Our commitment to protecting your data and privacy.</p>
            </div>
          </div>
        </div>

        {/* Content sections - Dashboard card style */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-info-circle text-neutral-600 mr-2"></i>
              Introduction
            </h2>
          </div>
          <p className="text-neutral-600 leading-relaxed mb-4">
            Maxpine Technologies Pvt. Ltd. ("we," "our," or "us") operates the MaxPine CRM platform. This
            Privacy Policy explains how we collect, use, disclose, and safeguard your information when you
            use our CRM services.
          </p>
          <p className="text-neutral-600 leading-relaxed">
            We are committed to protecting your personal data and respecting your privacy. By using our
            services, you consent to the data practices described in this policy.
          </p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-database text-neutral-600 mr-2"></i>
              Information We Collect
            </h2>
          </div>
          <h3 className="text-neutral-900 font-semibold mb-3">Personal Information</h3>
          <p className="text-neutral-600 leading-relaxed mb-4">We may collect personal information that you voluntarily provide to us when you:</p>
          <ul className="list-disc list-inside text-neutral-600 space-y-2 mb-2">
            <li>Register for a MaxPine CRM account</li>
            <li>Use our services, including lead management features</li>
            <li>Contact us for support or inquiries</li>
            <li>Participate in surveys or provide feedback</li>
          </ul>
          <p className="text-neutral-600">This can include your name, email address, phone number, company name and job title.</p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-cogs text-neutral-600 mr-2"></i>
              How We Use Your Information
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>Provide, maintain, and improve our CRM services</li>
            <li>Process transactions and manage your account</li>
            <li>Send technical notices, updates, security alerts, and support messages</li>
            <li>Respond to comments, questions, and requests</li>
            <li>Monitor usage patterns and detect security threats</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-lock text-neutral-600 mr-2"></i>
              Data Security
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>Encryption of data in transit and at rest</li>
            <li>Regular security assessments and audits</li>
            <li>Access controls and authentication mechanisms</li>
            <li>Secure data centers with physical and digital protections</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-user-check text-neutral-600 mr-2"></i>
              Your Rights
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li><strong>Access:</strong> Request access to your personal data</li>
            <li><strong>Correction:</strong> Request correction of inaccurate information</li>
            <li><strong>Deletion:</strong> Request deletion of your personal data</li>
            <li><strong>Portability:</strong> Request transfer of your data</li>
            <li><strong>Objection:</strong> Object to processing of your personal data</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-clipboard-list text-neutral-600 mr-2"></i>
              Data Retention
            </h2>
          </div>
          <p className="text-neutral-600">We retain your personal information as long as necessary to fulfill the purposes outlined in this policy and comply with legal obligations.</p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-envelope text-neutral-600 mr-2"></i>
              Contact Us
            </h2>
          </div>
          <div className="bg-neutral-50 p-4 rounded-lg">
            <p className="text-neutral-700 mb-2"><strong>Email:</strong> privacy@maxpine.com</p>
            <p className="text-neutral-700"><strong>Company:</strong> Maxpine Technologies Pvt. Ltd.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

