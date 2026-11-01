import { useState, useEffect } from "react";
import { SupportTicketService } from "../../services/supportTicketService";
import type { CreateTicketData, TicketPriority } from "../../types/supportTicket";
import Swal from "sweetalert2";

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
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      aria-labelledby="modal-title"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex items-center justify-center min-h-screen px-4 py-4">
        {/* Background overlay */}
        <div
          className="fixed inset-0 bg-neutral-900/50 backdrop-blur-sm transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />

        {/* Modal panel - must be relative to appear above overlay */}
        <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-gray-200 bg-white text-left shadow-2xl transition-all">
          {/* Header */}
          <div className="border-b border-gray-200 bg-white px-6 py-5 sticky top-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <i className="fas fa-ticket-alt text-primary text-lg"></i>
                </div>
                <div>
                  <h3
                    id="modal-title"
                    className="text-xl font-semibold text-neutral-900"
                  >
                    Create Support Ticket
                  </h3>
                  <p className="text-sm text-neutral-600">
                    Raise a new support request in the standard CRM workflow.
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-neutral-500 transition-colors hover:text-neutral-800"
                disabled={isSubmitting}
                type="button"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="bg-white px-6 py-6">
            <div className="space-y-5">
              {/* Subject */}
              <div>
                <label
                  htmlFor="subject"
                  className="mb-2 block text-sm font-medium text-neutral-700"
                >
                  Subject <span className="text-error">*</span>
                </label>
                <input
                  id="subject"
                  type="text"
                  value={formData.subject}
                  onChange={(e) => handleInputChange("subject", e.target.value)}
                  placeholder="Brief description of the issue"
                  className={`w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 ${
                    errors.subject ? "border-error" : "border-gray-300"
                  }`}
                  disabled={isSubmitting}
                  maxLength={255}
                />
                {errors.subject && (
                  <p className="mt-1 text-sm text-error">{errors.subject}</p>
                )}
              </div>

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
              <div>
                <label
                  htmlFor="description"
                  className="mb-2 block text-sm font-medium text-neutral-700"
                >
                  Description
                </label>
                <textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) =>
                    handleInputChange("description", e.target.value)
                  }
                  placeholder="Detailed description of the issue..."
                  rows={6}
                  className="w-full resize-none rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-neutral-500">
                  Provide as much detail as possible to help resolve your issue
                  quickly
                </p>
              </div>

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
                  <div className="mt-4 grid grid-cols-3 gap-3">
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
              <div>
                <label
                  htmlFor="video-url"
                  className="mb-2 block text-sm font-medium text-neutral-700"
                >
                  Loom Video URL <span className="text-xs text-neutral-500 font-normal">(Optional)</span>
                </label>
                <input
                  id="video-url"
                  type="url"
                  value={formData.video_url}
                  onChange={(e) => handleInputChange("video_url", e.target.value)}
                  placeholder="https://www.loom.com/share/..."
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-neutral-500">
                  Paste your Loom video link to attach a screen recording
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-lg border border-gray-300 px-6 py-2.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 font-medium text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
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
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
