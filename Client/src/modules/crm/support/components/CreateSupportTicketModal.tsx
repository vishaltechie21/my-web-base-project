import { useState, useEffect } from "react";
import { SupportTicketService } from "@crm/support/api/supportTicketService";
import type { CreateTicketData, TicketPriority } from "@crm/support/types";
import Swal from "sweetalert2";
import { Button, FormField, Input, Textarea, Modal } from '@shared/components/ui';

interface CreateSupportTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTicketCreated: () => void;
}

export default function CreateSupportTicketModal({
  isOpen,
  onClose,
  onTicketCreated,
}: CreateSupportTicketModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [formData, setFormData] = useState<CreateTicketData>({
    subject: "",
    description: "",
    priority: "medium",
    tags: [],
    image_urls: [],
    video_url: "",
  });

  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([]);

  const [errors, setErrors] = useState({
    subject: "",
  });

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setFormData({
        subject: "",
        description: "",
        priority: "medium",
        tags: [],
        image_urls: [],
        video_url: "",
      });
      setSelectedImages([]);
      setImagePreviewUrls([]);
      setErrors({ subject: "" });
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  const handleInputChange = (field: keyof CreateTicketData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const fileArray = Array.from(files);
      
      // Validate file sizes (1MB = 1,048,576 bytes)
      const maxImageSize = 1 * 1024 * 1024; // 1MB
      const invalidFiles = fileArray.filter(file => file.size > maxImageSize);
      
      if (invalidFiles.length > 0) {
        Swal.fire({
          icon: "error",
          title: "File Size Error",
          text: `Image size must be less than 1MB. ${invalidFiles.length} file(s) exceeded the limit.`,
        });
        e.target.value = "";
        return;
      }
      
      const newImages = [...selectedImages, ...fileArray];
      
      // Limit to 10 images max
      if (newImages.length > 10) {
        Swal.fire({
          icon: "warning",
          title: "Limit Exceeded",
          text: "Maximum 10 images allowed per ticket",
        });
        e.target.value = "";
        return;
      }

      setSelectedImages(newImages);

      // Generate preview URLs
      const newPreviewUrls = fileArray.map((file) =>
        URL.createObjectURL(file)
      );
      setImagePreviewUrls((prev) => [...prev, ...newPreviewUrls]);
    }
    // Reset input
    e.target.value = "";
  };

  const removeImage = (index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
    URL.revokeObjectURL(imagePreviewUrls[index]);
    setImagePreviewUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const validateForm = (): boolean => {
    const newErrors = { subject: "" };
    let isValid = true;

    if (!formData.subject.trim()) {
      newErrors.subject = "Subject is required";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setIsUploading(true);

    try {
      // Upload images to Cloudinary
      const imageUrls: string[] = [];

      for (const image of selectedImages) {
        const imageUrl = await SupportTicketService.uploadToCloudinary(
          image,
          "image"
        );
        imageUrls.push(imageUrl);
      }

      // Create ticket with media URLs
      const ticketData: CreateTicketData = {
        ...formData,
        image_urls: imageUrls,
      };

      await SupportTicketService.createTicket(ticketData);

      Swal.fire({
        icon: "success",
        title: "Success",
        text: "Support ticket created successfully",
        timer: 2000,
        showConfirmButton: false,
      });

      onTicketCreated();
      onClose();
    } catch (error) {
      console.error("Error creating ticket:", error);
      Swal.fire({
        icon: "error",
        title: "Error",
        text:
          error instanceof Error ? error.message : "Failed to create ticket",
      });
    } finally {
      setIsSubmitting(false);
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Create Support Ticket"
      subtitle="Raise a new support request in the standard CRM workflow."
      icon="fas fa-ticket-alt"
      size="lg"
      disableDismiss={isSubmitting}
    >
      <form onSubmit={handleSubmit} className="bg-white">
        <div className="space-y-3">
          {/* Subject */}
          <FormField label="Subject" htmlFor="subject" required error={errors.subject}>
            <Input
              id="subject"
              value={formData.subject}
              onChange={(e) => handleInputChange("subject", e.target.value)}
              placeholder="Brief description of the issue"
              disabled={isSubmitting}
              maxLength={255}
              invalid={Boolean(errors.subject)}
            />
          </FormField>

          {/* Priority */}
          <div>
            <label className="mb-2 block text-sm font-medium text-neutral-700">
              Priority
            </label>
            <div className="grid grid-cols-4 gap-3">
              {(
                ["low", "medium", "high", "urgent"] as TicketPriority[]
              ).map((priority) => (
                <button
                  key={priority}
                  type="button"
                  onClick={() => handleInputChange("priority", priority)}
                  className={`rounded-lg border-2 px-4 py-2.5 text-sm font-medium transition-all ${
                    formData.priority === priority
                      ? priority === "low"
                        ? "border-success bg-success/10 text-success"
                        : priority === "medium"
                          ? "border-info bg-info/10 text-info"
                          : priority === "high"
                            ? "border-warning bg-warning/10 text-warning"
                            : "border-error bg-error/10 text-error"
                      : "border-gray-300 bg-white text-neutral-700 hover:border-primary/40 hover:text-primary"
                  }`}
                  disabled={isSubmitting}
                >
                  {priority.charAt(0).toUpperCase() + priority.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <FormField
            label="Description"
            htmlFor="description"
            hint="Provide as much detail as possible to help resolve your issue quickly"
          >
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) =>
                handleInputChange("description", e.target.value)
              }
              placeholder="Detailed description of the issue..."
              rows={6}
              disabled={isSubmitting}
              className="resize-none"
            />
          </FormField>

          {/* Image Upload */}
          <div>
            <label className="mb-2 block text-sm font-medium text-neutral-700">
              Attach Images <span className="text-xs text-neutral-500 font-normal">(Max 10 images, 1MB each)</span>
            </label>
            <div className="flex items-center gap-3">
              <input
                type="file"
                id="image-upload"
                multiple
                accept="image/*"
                onChange={handleImageSelect}
                disabled={isSubmitting || isUploading || selectedImages.length >= 10}
                className="hidden"
              />
              <label
                htmlFor="image-upload"
                className="flex items-center gap-2 rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-3 cursor-pointer transition hover:border-primary hover:bg-primary/5 disabled:cursor-not-allowed"
              >
                <i className="fas fa-image text-primary text-lg"></i>
                <span className="text-sm font-medium text-neutral-700">
                  Choose Images
                </span>
              </label>
              <span className="text-xs text-neutral-500">
                {selectedImages.length}/10
              </span>
            </div>

            {/* Image Preview */}
            {imagePreviewUrls.length > 0 && (
              <div className="mt-2 grid grid-cols-3 gap-3">
                {imagePreviewUrls.map((url, index) => (
                  <div
                    key={index}
                    className="relative rounded-lg overflow-hidden border border-gray-200"
                  >
                    <img
                      src={url}
                      alt={`Preview ${index + 1}`}
                      className="w-full h-24 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      disabled={isSubmitting || isUploading}
                      className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-error text-white transition hover:bg-error/90"
                    >
                      <i className="fas fa-times text-xs"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Loom Video URL */}
          <FormField
            label={<>Loom Video URL <span className="text-xs text-neutral-500 font-normal">(Optional)</span></>}
            htmlFor="video-url"
            hint="Paste your Loom video link to attach a screen recording"
          >
            <Input
              id="video-url"
              type="url"
              value={formData.video_url}
              onChange={(e) => handleInputChange("video_url", e.target.value)}
              placeholder="https://www.loom.com/share/..."
              disabled={isSubmitting}
            />
          </FormField>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 mt-2 pt-2 border-t border-gray-200">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button size="sm" type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                {isUploading ? "Uploading..." : "Creating..."}
              </>
            ) : (
              <>
                <i className="fas fa-paper-plane"></i>
                Create Ticket
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
