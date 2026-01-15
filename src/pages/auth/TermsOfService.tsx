import { Link } from 'react-router-dom'

export default function TermsOfService() {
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
              <i className="fas fa-file-contract text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Terms of Service</h1>
              <p className="text-neutral-600 text-lg">Please read these terms carefully before using our CRM.</p>
            </div>
          </div>
        </div>

        {/* Sections */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-scale-balanced text-neutral-600 mr-2"></i>
              Agreement to Terms
            </h2>
          </div>
          <p className="text-neutral-600 leading-relaxed mb-4">
            By accessing and using Maxpine CRM ("the Service"), you agree to be bound by these terms.
            If you do not agree, you may not use the Service.
          </p>
          <p className="text-neutral-600">This is a legally binding agreement between you and Maxpine Technologies Pvt. Ltd.</p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-id-card text-neutral-600 mr-2"></i>
              Use License
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>Use the Service for business purposes as permitted by your organization</li>
            <li>Do not reverse engineer, decompile, or disassemble the software</li>
            <li>Do not interfere with other users' access to the Service</li>
            <li>Comply with all applicable laws and regulations</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-user-lock text-neutral-600 mr-2"></i>
              User Accounts
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>Provide accurate, current, and complete information during registration</li>
            <li>Maintain the security of your account credentials</li>
            <li>Accept responsibility for all activities that occur under your account</li>
            <li>Notify us immediately of any unauthorized use of your account</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-circle-exclamation text-neutral-600 mr-2"></i>
              Acceptable Use Policy
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>Do not violate laws or infringe others' rights</li>
            <li>Do not transmit harmful or offensive content</li>
            <li>Do not disrupt the Service or connected servers</li>
            <li>Do not collect or store personal data without consent</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-server text-neutral-600 mr-2"></i>
              Service Availability
            </h2>
          </div>
          <ul className="list-disc list-inside text-neutral-600 space-y-2">
            <li>We strive for high availability but do not guarantee uptime</li>
            <li>We do not warrant the Service to be error-free or secure</li>
            <li>Defects will be addressed as part of our roadmap and security process</li>
          </ul>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-triangle-exclamation text-neutral-600 mr-2"></i>
              Limitation of Liability
            </h2>
          </div>
          <p className="text-neutral-600">To the maximum extent permitted by law, we are not liable for indirect or consequential damages arising from use of the Service.</p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-pen-to-square text-neutral-600 mr-2"></i>
              Changes to Terms
            </h2>
          </div>
          <p className="text-neutral-600">We may update these terms from time to time. Continued use constitutes acceptance of the updated terms.</p>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-envelope text-neutral-600 mr-2"></i>
              Contact Information
            </h2>
          </div>
          <div className="bg-neutral-50 p-4 rounded-lg">
            <p className="text-neutral-700 mb-2"><strong>Email:</strong> legal@maxpine.com</p>
            <p className="text-neutral-700"><strong>Company:</strong> Maxpine Technologies Pvt. Ltd.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

