// src/pages/Lead/LeadForm.tsx

import React, { useMemo, useState } from 'react';

type LeadFormState = {
  company: string;
  salutation: string;
  firstName: string;
  lastName: string;
  title: string;
  email: string;
  phone: string;
  mobile: string;
  website: string;
  leadSource: string;
  leadStatus: string;
  industry: string;
  annualRevenue: string;
  employees: string;
  rating: string;
  skypeId: string;
  secondaryEmail: string;
  twitter: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  description: string;
};

const defaultState: LeadFormState = {
  company: '',
  salutation: '',
  firstName: '',
  lastName: '',
  title: '',
  email: '',
  phone: '',
  mobile: '',
  website: '',
  leadSource: '',
  leadStatus: '',
  industry: '',
  annualRevenue: '',
  employees: '',
  rating: '',
  skypeId: '',
  secondaryEmail: '',
  twitter: '',
  street: '',
  city: '',
  state: '',
  zip: '',
  country: '',
  description: '',
};

const LeadForm: React.FC = () => {
  const [form, setForm] = useState<LeadFormState>(defaultState);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const leadSourceOptions = useMemo(
    () => [
      '',
      'Advertisement',
      'Cold Call',
      'Employee Referral',
      'External Referral',
      'Online Store',
      'Partner',
      'Public Relations',
      'Sales Email Alias',
      'Seminar Partner',
      'Internal Seminar',
      'Trade Show',
      'Web Download',
      'Web Research',
      'Chat',
      'Facebook',
      'Twitter',
      'Website',
    ],
    []
  );

  const leadStatusOptions = useMemo(
    () => [
      '',
      'Not Contacted',
      'Attempted to Contact',
      'Contacted',
      'Qualified',
      'Unqualified',
      'Junk Lead',
      'Lost Lead',
    ],
    []
  );

  const industryOptions = useMemo(
    () => [
      '',
      'Apparel',
      'Banking',
      'Biotechnology',
      'Consulting',
      'Education',
      'Electronics',
      'Energy',
      'Engineering',
      'Entertainment',
      'Finance',
      'Food & Beverage',
      'Government',
      'Healthcare',
      'Hospitality',
      'Insurance',
      'Legal',
      'Manufacturing',
      'Media',
      'Not For Profit',
      'Recreation',
      'Retail',
      'Shipping',
      'Technology',
      'Telecommunications',
      'Transportation',
      'Utilities',
      'Other',
    ],
    []
  );

  const ratingOptions = useMemo(
    () => ['', 'Acquired', 'Active', 'Market Failed', 'Project Cancelled', 'Shutdown'],
    []
  );

  const updateField = (key: keyof LeadFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!form.company.trim()) newErrors.company = 'Company is required';
    if (!form.lastName.trim()) newErrors.lastName = 'Last name is required';
    // Require at least one of email or phone
    if (!form.email.trim() && !form.phone.trim()) {
      newErrors.email = 'Provide email or phone';
      newErrors.phone = 'Provide email or phone';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    // Submit stub: integrate with backend or Supabase here
    // For now, log and reset
    // eslint-disable-next-line no-console
    console.log('Lead Created:', form);
    setForm(defaultState);
    setErrors({});
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <form id="lead-form" onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow border">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Lead Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Company<span className="text-red-500"> *</span></label>
            <input
              type="text"
              value={form.company}
              onChange={(e) => updateField('company', e.target.value)}
              className={`mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 ${errors.company ? 'border-red-500' : ''}`}
            />
            {errors.company && <p className="text-xs text-red-600 mt-1">{errors.company}</p>}
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="col-span-1">
              <label className="block text-sm font-medium text-gray-700">Salutation</label>
              <select
                value={form.salutation}
                onChange={(e) => updateField('salutation', e.target.value)}
                className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
              >
                <option value=""></option>
                <option>Mr.</option>
                <option>Ms.</option>
                <option>Mrs.</option>
                <option>Dr.</option>
              </select>
            </div>
            <div className="col-span-3">
              <label className="block text-sm font-medium text-gray-700">First Name</label>
              <input
                type="text"
                value={form.firstName}
                onChange={(e) => updateField('firstName', e.target.value)}
                className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Last Name<span className="text-red-500"> *</span></label>
            <input
              type="text"
              value={form.lastName}
              onChange={(e) => updateField('lastName', e.target.value)}
              className={`mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 ${errors.lastName ? 'border-red-500' : ''}`}
            />
            {errors.lastName && <p className="text-xs text-red-600 mt-1">{errors.lastName}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              className={`mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 ${errors.email ? 'border-red-500' : ''}`}
            />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              className={`mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 ${errors.phone ? 'border-red-500' : ''}`}
            />
            {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Mobile</label>
            <input
              type="tel"
              value={form.mobile}
              onChange={(e) => updateField('mobile', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Website</label>
            <input
              type="url"
              value={form.website}
              onChange={(e) => updateField('website', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Lead Source</label>
            <select
              value={form.leadSource}
              onChange={(e) => updateField('leadSource', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            >
              {leadSourceOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Lead Status</label>
            <select
              value={form.leadStatus}
              onChange={(e) => updateField('leadStatus', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            >
              {leadStatusOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Industry</label>
            <select
              value={form.industry}
              onChange={(e) => updateField('industry', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            >
              {industryOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Annual Revenue</label>
            <input
              type="number"
              inputMode="decimal"
              value={form.annualRevenue}
              onChange={(e) => updateField('annualRevenue', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">No. of Employees</label>
            <input
              type="number"
              inputMode="numeric"
              value={form.employees}
              onChange={(e) => updateField('employees', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Rating</label>
            <select
              value={form.rating}
              onChange={(e) => updateField('rating', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            >
              {ratingOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Skype ID</label>
            <input
              type="text"
              value={form.skypeId}
              onChange={(e) => updateField('skypeId', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Secondary Email</label>
            <input
              type="email"
              value={form.secondaryEmail}
              onChange={(e) => updateField('secondaryEmail', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Twitter</label>
            <input
              type="text"
              value={form.twitter}
              onChange={(e) => updateField('twitter', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

        </div>

        <hr className="my-6" />
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Address Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700">Street</label>
            <input
              type="text"
              value={form.street}
              onChange={(e) => updateField('street', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => updateField('city', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => updateField('state', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Zip Code</label>
            <input
              type="text"
              value={form.zip}
              onChange={(e) => updateField('zip', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Country</label>
            <input
              type="text"
              value={form.country}
              onChange={(e) => updateField('country', e.target.value)}
              className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
            />
          </div>
        </div>

        <hr className="my-6" />
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Description Information</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700">Description</label>
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            className="mt-1 w-full rounded border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500"
          />
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="submit"
            className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(defaultState);
              setErrors({});
            }}
            className="px-4 py-2 rounded border bg-white hover:bg-gray-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};

export default LeadForm;
