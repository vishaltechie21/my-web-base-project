import { Request, Response } from 'express';
import { Readable } from 'stream';
import { ResumeParserService } from '../services/resumeParserService.js';
import { JobApplicationService } from '../services/jobApplicationService.js';
import { cloudinary } from '../config/cloudinary.js';

interface CreatedResult {
  name: string;
  email: string;
  phone: string | null;
  assigned_hr: string | null;
  id: string;
}

interface SkippedResult {
  name: string;
  email: string;
  reason: string;
}

interface FailedResult {
  filename: string;
  error: string;
}

export class ResumeUploadController {
  /**
   * Process uploaded resume files and create job applications.
   * Accepts multipart/form-data with field "resumes" (array) and optional "position_applied".
   */
  static async createFromResumes(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).userId;
      const userRole = (req as any).userRole;
      const organizationId = (req as any).organizationId;

      if (!userId || !organizationId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Only organization and HR with recruitment permission can use this
      if (!['organization', 'hr', 'administrator'].includes(userRole)) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      const files = req.files as Express.Multer.File[];
      const positionApplied = req.body?.position_applied?.trim() || null;

      if (!files || files.length === 0) {
        res.status(400).json({ error: 'No resume files uploaded' });
        return;
      }

      if (files.length > 10) {
        res.status(400).json({ error: 'Maximum 10 files per batch' });
        return;
      }

      const created: CreatedResult[] = [];
      const skipped: SkippedResult[] = [];
      const failed: FailedResult[] = [];

      // Seed default stages if not already done
      await JobApplicationService.seedDefaultStages(organizationId);

      for (const file of files) {
        try {
          // 1. Parse the resume to extract candidate info
          const parsed = await ResumeParserService.parseResume(
            file.buffer,
            file.mimetype
          );

          // 2. Validate required fields
          if (!parsed.candidate_email) {
            failed.push({
              filename: file.originalname,
              error: 'Could not extract email address from resume',
            });
            continue;
          }

          if (!parsed.candidate_name) {
            failed.push({
              filename: file.originalname,
              error: 'Could not extract candidate name from resume',
            });
            continue;
          }

          // 3. Check for duplicate applications
          const duplicateCheck = await JobApplicationService.checkDuplicate(
            organizationId,
            parsed.candidate_email,
            parsed.candidate_phone || undefined
          );

          if (duplicateCheck.isDuplicate) {
            skipped.push({
              name: parsed.candidate_name,
              email: parsed.candidate_email,
              reason: 'Candidate already has an active application',
            });
            continue;
          }

          // 4. Upload to Cloudinary
          let resumeUrl: string | null = null;
          try {
            const uploadResult = await new Promise<{ secure_url: string }>((resolve, reject) => {
              const ext = file.originalname.split('.').pop()?.toLowerCase();
              const resourceType = ['pdf', 'doc', 'docx'].includes(ext || '') ? 'raw' : 'image';
              const baseName = file.originalname.replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
              // Include extension in public_id so the Cloudinary URL retains the file extension
              // This enables browser-side MIME detection for preview and correct download format
              const publicId = ext ? `${Date.now()}-${baseName}.${ext}` : `${Date.now()}-${baseName}`;

              const uploadStream = cloudinary.uploader.upload_stream(
                {
                  folder: 'crm_uploads/resumes',
                  resource_type: resourceType as any,
                  public_id: publicId,
                },
                (error: any, result: any) => {
                  if (error) reject(error);
                  else resolve(result);
                }
              );

              Readable.from(file.buffer).pipe(uploadStream);
            });
            resumeUrl = uploadResult.secure_url;
          } catch (uploadErr) {
            console.error('Cloudinary upload failed for:', file.originalname, uploadErr);
            // Continue without resume URL — the application can still be created
          }

          // 5. Auto-assign HR
          const assignedHrId = await JobApplicationService.autoAssignToHr(organizationId);

          // 6. Create the job application
          const application = await JobApplicationService.createFromWebhook(
            {
              organization_id: organizationId,
              candidate_name: parsed.candidate_name,
              candidate_email: parsed.candidate_email,
              candidate_phone: parsed.candidate_phone ?? undefined,
              candidate_resume_url: resumeUrl ?? undefined,
              position_applied: positionApplied ?? undefined,
              source: 'Resume Upload',
            },
            assignedHrId
          );

          created.push({
            id: application.id,
            name: parsed.candidate_name,
            email: parsed.candidate_email,
            phone: parsed.candidate_phone,
            assigned_hr: assignedHrId,
          });
        } catch (fileErr: unknown) {
          console.error('Error processing resume:', file.originalname, fileErr);
          failed.push({
            filename: file.originalname,
            error: fileErr instanceof Error ? fileErr.message : 'Failed to process resume',
          });
        }
      }

      res.status(200).json({
        success: true,
        summary: {
          total: files.length,
          created: created.length,
          skipped: skipped.length,
          failed: failed.length,
        },
        created,
        skipped,
        failed,
      });
    } catch (err: unknown) {
      console.error('Error in createFromResumes:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  }

  /**
   * Upload a single resume file and return the Cloudinary URL.
   * POST /api/job-applications/upload-resume-file
   */
  static async uploadSingleResume(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).userId;
      const userRole = (req as any).userRole;

      if (!userId || !['organization', 'hr', 'administrator'].includes(userRole)) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      const file = req.file as Express.Multer.File;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const uploadResult = await new Promise<{ secure_url: string }>((resolve, reject) => {
        const ext = file.originalname.split('.').pop()?.toLowerCase();
        const resourceType = ['pdf', 'doc', 'docx'].includes(ext || '') ? 'raw' : 'image';
        const baseName = file.originalname.replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
        const publicId = ext ? `${Date.now()}-${baseName}.${ext}` : `${Date.now()}-${baseName}`;

        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: 'crm_uploads/resumes',
            resource_type: resourceType as any,
            public_id: publicId,
          },
          (error: any, result: any) => {
            if (error) reject(error);
            else resolve(result);
          }
        );

        Readable.from(file.buffer).pipe(uploadStream);
      });

      res.json({ success: true, url: uploadResult.secure_url });
    } catch (err: unknown) {
      console.error('Error uploading resume file:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to upload file',
      });
    }
  }
}
