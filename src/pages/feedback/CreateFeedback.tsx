import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization';
import { FeedbackService } from '../../services/feedbackService';
import { DocumentService } from '../../services/documentService';
import type { CreateFeedbackDTO, FeedbackAttachment } from '../../types/feedback';

export default function CreateFeedback() {
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const { organizationId } = useHRMSOrganization();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<CreateFeedbackDTO>({
    title: '',
    description: '',
    type: 'suggestion',
    priority: 'medium',
    recipient_type: 'hr',
    is_anonymous: false,
    attachments: []
  });

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string>('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    setError(null);
    setUploadStatus('');

    try {
      const attachments: FeedbackAttachment[] = [];

      // 1. Upload files first if any
      if (selectedFiles.length > 0) {
        setUploadStatus('Uploading attachments...');
        const docService = new DocumentService(user);

        for (const file of selectedFiles) {
          try {
            const doc = await docService.uploadDocument(
              user.id,
              file,
              'other', // Using 'other' as generic type for feedback attachments
              {
                title: `Feedback Attachment: ${file.name}`,
                is_confidential: formData.recipient_type !== 'organization', // Confidential if not public
                metadata: {
                  source: 'feedback_attachment',
                  feedback_title: formData.title
                }
              }
            );

            attachments.push({
              file_url: `doc_id:${doc.id}`,
              file_name: doc.file_name,
              file_type: doc.mime_type
            });
          } catch (uploadErr) {
            console.error('Failed to upload file:', file.name, uploadErr);
            // Decide if we want to fail the whole process or just skip this file
            // For now, let's warn but continue? Or fail?
            // Safer to fail so user knows attachment is missing.
            const errorMessage = uploadErr instanceof Error ? uploadErr.message : 'Unknown error during upload';
            throw new Error(`Failed to upload ${file.name}: ${errorMessage}`);
          }
        }
      }

      setUploadStatus('Submitting feedback...');
      const service = new FeedbackService(user, organizationId);

      // Update form data with attachments
      const finalData = {
        ...formData,
        attachments: attachments
      };

      await service.createFeedback(finalData);
      navigate('/feedback');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setLoading(false);
      setUploadStatus('');
    }
  };

  return (
    <div className="min-h-screen bg-background py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Navigation & Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/feedback')}
            className="group flex items-center text-sm font-medium text-neutral-500 hover:text-primary transition-colors mb-6"
          >
            <div className="w-8 h-8 rounded-full bg-white border border-neutral-200 flex items-center justify-center mr-3 group-hover:border-primary/50 group-hover:shadow-sm transition-all text-neutral-600">
              <i className="fas fa-arrow-left text-xs group-hover:-translate-x-0.5 transition-transform"></i>
            </div>
            Back to Feedback List
          </button>

          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg text-white">
              <i className="fas fa-pen-nib text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Submit Feedback</h1>
              <p className="text-neutral-600 text-lg">
                Share your thoughts, report issues, or send suggestions to the team.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary rounded-lg shadow-lg border border-neutral-200 overflow-hidden">
          {/* Progress/Status Bar - Visual Polish */}
          <div className="h-1 w-full bg-gray-50">
            <div className={`h-full bg-primary transition-all duration-500 ease-out ${loading ? 'w-full animate-pulse' : 'w-0'}`}></div>
          </div>

          <div className="p-8 sm:p-10">
            {error && (
              <div className="mb-8 bg-red-50 border border-red-100 rounded-xl p-4 flex items-start gap-3">
                <i className="fas fa-exclamation-circle text-red-500 mt-0.5 text-lg"></i>
                <div className="text-sm text-red-700">
                  <span className="font-semibold block mb-1">Submission Error</span>
                  {error}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Main Content Group */}
              <div className="space-y-6">

                {/* Subject - Hero Input */}
                <div className="relative group">
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">Subject</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <i className="fas fa-heading text-gray-400 group-focus-within:text-primary transition-colors"></i>
                    </div>
                    <input
                      type="text"
                      name="title"
                      required
                      value={formData.title}
                      onChange={handleChange}
                      className="block w-full pl-11 pr-4 py-4 bg-gray-50 border-gray-200 border-2 rounded-xl text-gray-900 placeholder-gray-400 focus:bg-white focus:border-primary focus:ring-0 transition-all text-lg font-medium"
                      placeholder="What is this regarding?"
                    />
                  </div>
                </div>

                {/* 3-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                  {/* Type */}
                  <div className="group">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">Type</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <i className="fas fa-tag text-gray-400 group-focus-within:text-primary transition-colors"></i>
                      </div>
                      <select
                        name="type"
                        value={formData.type}
                        onChange={handleChange}
                        className="block w-full pl-10 pr-10 py-3 bg-gray-50 border-gray-200 border rounded-xl text-gray-900 focus:bg-white focus:border-primary focus:ring-primary/20 transition-all appearance-none cursor-pointer hover:bg-gray-100/50"
                      >
                        <option value="suggestion">Suggestion 💡</option>
                        <option value="complaint">Complaint ⚠️</option>
                        <option value="appreciation">Appreciation ❤️</option>
                        <option value="issue">Issue 🐛</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                        <i className="fas fa-chevron-down text-xs"></i>
                      </div>
                    </div>
                  </div>

                  {/* Priority */}
                  <div className="group">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">Priority</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <i className="fas fa-layer-group text-gray-400 group-focus-within:text-primary transition-colors"></i>
                      </div>
                      <select
                        name="priority"
                        value={formData.priority}
                        onChange={handleChange}
                        className="block w-full pl-10 pr-10 py-3 bg-gray-50 border-gray-200 border rounded-xl text-gray-900 focus:bg-white focus:border-primary focus:ring-primary/20 transition-all appearance-none cursor-pointer hover:bg-gray-100/50"
                      >
                        <option value="low">Low Priority</option>
                        <option value="medium">Medium Priority</option>
                        <option value="high">High Priority</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                        <i className="fas fa-chevron-down text-xs"></i>
                      </div>
                    </div>
                  </div>

                  {/* Recipient */}
                  <div className="group">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">Recipient</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <i className="fas fa-user-friends text-gray-400 group-focus-within:text-primary transition-colors"></i>
                      </div>
                      <select
                        name="recipient_type"
                        value={formData.recipient_type}
                        onChange={handleChange}
                        className="block w-full pl-10 pr-10 py-3 bg-gray-50 border-gray-200 border rounded-xl text-gray-900 focus:bg-white focus:border-primary focus:ring-primary/20 transition-all appearance-none cursor-pointer hover:bg-gray-100/50"
                      >
                        <option value="hr">Human Resources (HR)</option>
                        <option value="manager">My Manager</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                        <i className="fas fa-chevron-down text-xs"></i>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div className="group">
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">Description</label>
                  <textarea
                    name="description"
                    required
                    rows={8}
                    value={formData.description}
                    onChange={handleChange}
                    className="block w-full p-4 bg-gray-50 border-gray-200 border rounded-xl text-gray-900 placeholder-gray-400 focus:bg-white focus:border-primary focus:ring-primary/20 transition-all resize-y"
                    placeholder="Please minimize ambiguity and include all relevant details..."
                  />
                  <p className="mt-2 text-xs text-gray-400 text-right">Markdown supported</p>
                </div>
              </div>

              <div className="border-t border-gray-100 my-8"></div>

              {/* Attachments Area */}
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Attachments</label>
                <div
                  className={`relative group border-2 border-dashed rounded-2xl p-8 transition-all cursor-pointer text-center
                    ${selectedFiles.length > 0 ? 'border-primary/50 bg-primary/5' : 'border-gray-200 hover:border-primary hover:bg-gray-50'}
                  `}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    id="file-upload"
                    type="file"
                    multiple
                    ref={fileInputRef}
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  <div className="space-y-4 pointer-events-none">
                    <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center transition-transform group-hover:scale-110 
                      ${selectedFiles.length > 0 ? 'bg-white shadow-sm text-primary' : 'bg-gray-100 text-gray-400 group-hover:bg-primary/10 group-hover:text-primary'}
                    `}>
                      <i className="fas fa-cloud-upload-alt text-2xl"></i>
                    </div>
                    <div>
                      <span className="text-primary font-semibold">Click to upload</span>
                      <span className="text-gray-500"> or drag and drop</span>
                      <p className="text-xs text-gray-400 mt-1">Supported: JPG, PNG, PDF, DOCX (Max 10MB)</p>
                    </div>
                  </div>
                </div>

                {/* File List */}
                {selectedFiles.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedFiles.map((file, index) => (
                      <div key={index} className="flex items-center p-3 bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center mr-3 
                          ${file.type.includes('image') ? 'bg-purple-50 text-purple-600' :
                            file.type.includes('pdf') ? 'bg-red-50 text-red-600' : 'bg-primary/10 text-primary'}
                        `}>
                          <i className={`fas ${file.type.includes('image') ? 'fa-image' : file.type.includes('pdf') ? 'fa-file-pdf' : 'fa-file-alt'}`}></i>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                          <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(0)} KB</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleRemoveFile(index); }}
                          className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                        >
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Anonymous Toggle */}
              <div
                className={`flex items-center p-4 rounded-xl border transition-all cursor-pointer ${formData.is_anonymous ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'}`}
                onClick={() => setFormData(prev => ({ ...prev, is_anonymous: !prev.is_anonymous }))}
              >
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center mr-4 transition-colors ${formData.is_anonymous ? 'bg-amber-100 text-amber-600' : 'bg-white text-gray-400'}`}>
                  <i className={`fas ${formData.is_anonymous ? 'fa-user-secret' : 'fa-user'} text-xl`}></i>
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className={`font-semibold ${formData.is_anonymous ? 'text-amber-900' : 'text-gray-700'}`}>Submit Anonymously</span>
                    <div className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-300 ease-in-out ${formData.is_anonymous ? 'bg-amber-500' : 'bg-gray-300'}`}>
                      <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ease-in-out ${formData.is_anonymous ? 'translate-x-5' : 'translate-x-0'}`}></div>
                    </div>
                  </div>
                  <p className={`text-sm mt-0.5 ${formData.is_anonymous ? 'text-amber-700' : 'text-gray-500'}`}>
                    Your identity will be hidden from the recipient. HR admins may strictly still see metadata if required for compliance.
                  </p>
                </div>
                {/* Hidden checkbox for form binding if needed, but we handle via state */}
                <input
                  type="checkbox"
                  name="is_anonymous"
                  checked={formData.is_anonymous}
                  onChange={handleChange}
                  className="hidden"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => navigate('/feedback')}
                  className="px-6 py-2.5 rounded-xl text-sm font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-8 py-2.5 bg-primary hover:bg-primary-dark text-white text-sm font-semibold rounded-xl shadow-lg shadow-primary/30 hover:shadow-primary/50 transform hover:-translate-y-0.5 transition-all disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none flex items-center"
                >
                  {loading ? (
                    <>
                      <i className="fas fa-circle-notch fa-spin mr-2"></i>
                      {uploadStatus || 'Processing...'}
                    </>
                  ) : (
                    <>
                      <i className="fas fa-paper-plane mr-2"></i>
                      Submit Feedback
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
