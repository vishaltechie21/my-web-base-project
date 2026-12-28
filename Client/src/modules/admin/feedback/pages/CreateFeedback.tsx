import { useState, useRef, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { FeedbackService } from '@shared/api/feedbackService';
import { DocumentService } from '@shared/api/documentService';
import type { CreateFeedbackDTO, FeedbackAttachment } from '@shared/types/feedback';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  FormActions,
  FormField,
  FormFieldSpan,
  FormGrid,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '@shared/components/ui';

const TYPES = [
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'appreciation', label: 'Appreciation' },
  { value: 'issue', label: 'Issue' },
];
const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];
const RECIPIENTS = [
  { value: 'hr', label: 'Human Resources (HR)' },
  { value: 'manager', label: 'My Manager' },
  { value: 'organization', label: 'Organization' },
];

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

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!user) return;
    if (!formData.title.trim() || !formData.description.trim()) {
      setError('Enter a subject and a description.');
      return;
    }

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
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="New Feedback"
        subtitle="A suggestion, a complaint, thanks or a problem."
        icon="fas fa-comment-dots"
        onBack={() => navigate('/feedback')}
      />

      <Form className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5" onSubmit={() => void handleSubmit()}>
        <FormGrid columns={3}>
          <FormFieldSpan>
            <FormField label="Subject" required>
              <Input name="title" value={formData.title} onChange={handleChange} />
            </FormField>
          </FormFieldSpan>
          <FormField label="Type">
            <Select name="type" value={formData.type} options={TYPES} onChange={handleChange} />
          </FormField>
          <FormField label="Priority">
            <Select name="priority" value={formData.priority} options={PRIORITIES} onChange={handleChange} />
          </FormField>
          <FormField label="Send to">
            <Select name="recipient_type" value={formData.recipient_type} options={RECIPIENTS} onChange={handleChange} />
          </FormField>
          <FormFieldSpan>
            <FormField label="Description" required>
              <Textarea name="description" rows={6} value={formData.description} onChange={handleChange} />
            </FormField>
          </FormFieldSpan>
        </FormGrid>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon="fas fa-paperclip" onClick={() => fileInputRef.current?.click()}>
            Attach Files
          </Button>
          <span className="text-[11px] text-neutral-500">JPG, PNG, PDF or DOCX, up to 10 MB each</span>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileChange} />
        </div>
        {selectedFiles.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {selectedFiles.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-lg border border-neutral-200 py-1 pl-2.5 pr-1 text-xs text-neutral-700">
                <span className="max-w-48 truncate">{file.name}</span>
                <span className="text-neutral-500">{(file.size / 1024).toFixed(0)} KB</span>
                <Button size="xs" variant="ghost" iconOnly icon="fas fa-times" aria-label={`Remove ${file.name}`} onClick={() => handleRemoveFile(index)} />
              </li>
            ))}
          </ul>
        )}

        <Checkbox
          label="Send without my name"
          description="The person who receives it does not see who wrote it. HR may still see it where the law requires."
          checked={formData.is_anonymous}
          onChange={(event) => setFormData(prev => ({ ...prev, is_anonymous: event.target.checked }))}
        />

        {error && <Alert>{error}</Alert>}

        <FormActions>
          <Button variant="secondary" onClick={() => navigate('/feedback')}>
            Cancel
          </Button>
          <Button type="submit" icon="fas fa-paper-plane" loading={loading}>
            {loading && uploadStatus ? uploadStatus : 'Submit Feedback'}
          </Button>
        </FormActions>
      </Form>
    </div>
  );
}
