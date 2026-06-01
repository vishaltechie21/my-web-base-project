/**
 * Resume Parser Service — Regex-based extraction (no AI dependency)
 * Extracts candidate name, email, and phone from resume text.
 */

interface ParsedResume {
  candidate_name: string | null;
  candidate_email: string | null;
  candidate_phone: string | null;
}

// Common resume header lines to skip when looking for the name
const NAME_BLOCKLIST = [
  'resume', 'curriculum vitae', 'cv', 'biodata', 'bio data', 'profile',
  'personal details', 'personal information', 'contact', 'contact details',
  'contact information', 'objective', 'career objective', 'summary',
  'professional summary', 'about me', 'about', 'experience', 'education',
  'skills', 'references', 'cover letter', 'application', 'confidential',
  'strictly confidential', 'page', 'date', 'name', 'email', 'phone',
  'address', 'mobile', 'tel', 'www', 'http',
];

export class ResumeParserService {

  /**
   * Extract raw text from a PDF buffer.
   */
  static async extractTextFromPdf(buffer: Buffer): Promise<string> {
    const pdfParseModule = await import('pdf-parse');
    const PDFParseClass = (pdfParseModule as any).PDFParse;
    const parser = new PDFParseClass(new Uint8Array(buffer));
    const result = await parser.getText();

    // Debug: log what getText() actually returns
    console.log('[PDF Debug] getText type:', typeof result, 'isArray:', Array.isArray(result));
    if (Array.isArray(result)) {
      console.log('[PDF Debug] array length:', result.length, 'first element type:', typeof result[0]);
      if (result[0] && typeof result[0] === 'object') {
        console.log('[PDF Debug] first element keys:', Object.keys(result[0]));
        console.log('[PDF Debug] first element sample:', JSON.stringify(result[0]).slice(0, 300));
      }
    }

    // Handle all possible return formats
    if (typeof result === 'string') return result;
    if (Array.isArray(result)) {
      return result.map((item: any) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          // Try common property names for text content
          return item.text || item.str || item.content || item.value || JSON.stringify(item);
        }
        return String(item ?? '');
      }).join('\n');
    }
    if (result && typeof result === 'object') {
      return (result as any).text || (result as any).str || JSON.stringify(result);
    }
    return String(result ?? '');
  }

  /**
   * Extract raw text from a DOCX buffer.
   */
  static async extractTextFromDocx(buffer: Buffer): Promise<string> {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return result.value || '';
  }

  /**
   * Extract text from a file buffer based on its MIME type.
   */
  static async extractText(buffer: Buffer, mimetype: string): Promise<string> {
    if (mimetype === 'application/pdf') {
      return this.extractTextFromPdf(buffer);
    }
    if (
      mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimetype === 'application/msword'
    ) {
      return this.extractTextFromDocx(buffer);
    }
    // Fallback: treat as plain text
    return buffer.toString('utf-8');
  }

  /**
   * Extract email from resume text using regex.
   * Takes the first email found (usually the candidate's personal email near the top).
   */
  static extractEmail(text: string): string | null {
    const emailRegex = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
    const matches = text.match(emailRegex);
    if (!matches || matches.length === 0) return null;
    // Return the first email, lowercased
    return matches[0].toLowerCase();
  }

  /**
   * Extract phone number from resume text using regex.
   * Handles Indian phone number formats: +91, 91-, 0XXXX, bare 10-digit.
   */
  static extractPhone(text: string): string | null {
    // Remove common separators to normalize
    const cleaned = text.replace(/\r\n/g, '\n');

    // Strategy: Find all sequences of digits (with optional +, spaces, hyphens, dots, parens)
    // that look like phone numbers
    const phonePatterns = [
      // +91 followed by 10 digits (with optional separators)
      /(?:\+91[\s.\-]?)([6-9]\d[\s.\-]?\d{4}[\s.\-]?\d{4})/g,
      // 91 followed by 10 digits
      /(?:91[\s.\-])([6-9]\d[\s.\-]?\d{4}[\s.\-]?\d{4})/g,
      // 0 followed by 10 digits
      /(?:0)([6-9]\d[\s.\-]?\d{4}[\s.\-]?\d{4})/g,
      // Bare 10-digit Indian mobile starting with 6-9
      /\b([6-9]\d{9})\b/g,
      // 10 digits with separators starting with 6-9
      /\b([6-9]\d[\s.\-]?\d{4}[\s.\-]?\d{4})\b/g,
    ];

    for (const pattern of phonePatterns) {
      const match = pattern.exec(cleaned);
      if (match) {
        // Strip all non-digits and take last 10
        const digits = match[1]?.replace(/\D/g, '') || match[0].replace(/\D/g, '');
        const last10 = digits.slice(-10);
        if (last10.length === 10 && /^[6-9]/.test(last10)) {
          return last10;
        }
      }
    }

    // Fallback: find any 10+ digit sequence
    const allDigitGroups = cleaned.match(/[\d\s.\-+()]{10,20}/g);
    if (allDigitGroups) {
      for (const group of allDigitGroups) {
        const digits = group.replace(/\D/g, '');
        const last10 = digits.slice(-10);
        if (last10.length === 10 && /^[6-9]/.test(last10)) {
          return last10;
        }
      }
    }

    return null;
  }

  /**
   * Extract candidate name from resume text using heuristics.
   * Strategy: The name is usually the first meaningful line of a resume.
   * Fallback: Try to derive from the email prefix.
   */
  static extractName(text: string): string | null {
    const lines = text
      .split(/\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);

    // Words that indicate a line is content/description, NOT a name
    const CONTENT_WORDS = [
      'and', 'the', 'with', 'for', 'from', 'using', 'like', 'such', 'also',
      'including', 'based', 'data', 'web', 'api', 'sql', 'mysql', 'mongodb',
      'java', 'javascript', 'python', 'html', 'css', 'react', 'node',
      'express', 'database', 'databases', 'server', 'cloud', 'aws',
      'development', 'developer', 'engineer', 'engineering', 'technology',
      'technologies', 'technical', 'computer', 'science', 'software',
      'management', 'system', 'systems', 'application', 'applications',
      'year', 'years', 'experience', 'student', 'proficient', 'seeking',
      'implementing', 'managing', 'stack', 'full', 'backend', 'frontend',
      'restful', 'hands', 'modern', 'strong', 'entry', 'level', 'role',
    ];

    // Lorem Ipsum / placeholder words — never part of a real name
    const LOREM_WORDS = [
      'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing',
      'elit', 'sed', 'diam', 'nonummy', 'nibh', 'euismod', 'tincidunt',
      'laoreet', 'dolore', 'magna', 'aliquam', 'erat', 'volutpat', 'tempor',
      'invidunt', 'labore', 'sadipscing', 'elitr', 'consetetur',
    ];

    // Prefer lines from the top of the document (first 15 lines), then fall back to rest
    const candidateLines = lines.slice(0, 15);
    const fallbackLines = lines.slice(15);

    for (const lineGroup of [candidateLines, fallbackLines]) {
      for (const line of lineGroup) {
        const lower = line.toLowerCase();

        // Skip if matches any blocklist word
        if (NAME_BLOCKLIST.some(blocked => lower === blocked || lower.startsWith(blocked + ':'))) {
          continue;
        }

        // Skip lines that contain email addresses
        if (line.includes('@')) continue;

        // Skip lines that are too long (likely a sentence/paragraph)
        if (line.length > 40) continue;

        // Skip lines ending with a period or comma (names don't, but sentences do)
        if (line.endsWith('.') || line.endsWith(',')) continue;

        // Skip lines with special characters that indicate non-name content
        if (/[|:\\/\\•●■►▪→#\[\]{}()+\-,;]/.test(line)) continue;

        // Skip lines that are mostly numeric (>50% digits — phone, date, etc.)
        const digitRatio = (line.match(/\d/g) || []).length / line.length;
        if (digitRatio > 0.5) continue;

        // Name should be 1-5 words (allow single word for cases like "Vishakha")
        const words = line.split(/\s+/).filter(w => w.length > 0);
        if (words.length < 1 || words.length > 5) continue;

        // Each word should be mostly alphabetic or a short alphanumeric token (e.g. "3" in "Name 3")
        const allWordsValid = words.every(w => /^[A-Za-z][A-Za-z.']*$/.test(w) || /^[A-Za-z0-9]+$/.test(w));
        if (!allWordsValid) continue;

        // Skip lines containing common content/technical words
        const lowerWords = words.map(w => w.toLowerCase());
        const hasContentWord = lowerWords.some(w => CONTENT_WORDS.includes(w));
        if (hasContentWord) continue;

        // Skip lines that contain Lorem Ipsum words
        const hasLoremWord = lowerWords.some(w => LOREM_WORDS.includes(w));
        if (hasLoremWord) continue;

        // This line looks like a name! Title-case normalize it.
        const normalized = words
          .map(w => {
            if (w.length <= 2 && w.endsWith('.')) return w.toUpperCase(); // Initials like "K."
            if (/^\d+$/.test(w)) return w; // Keep pure numbers as-is (e.g. "Name 3")
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
          })
          .join(' ');

        return normalized;
      }
    }

    // Fallback: try to derive name from email (e.g. "om.prakash@gmail.com" → "Om Prakash")
    const email = this.extractEmail(text);
    if (email) {
      const prefix = (email.split('@')[0] ?? '')
        .replace(/[0-9_]/g, '')        // remove digits and underscores
        .replace(/\./g, ' ')            // dots → spaces
        .trim();
      const nameParts = prefix.split(/\s+/).filter(p => p.length > 1);
      if (nameParts.length >= 2) {
        return nameParts
          .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
          .join(' ');
      }
    }

    return null;
  }

  /**
   * Parse a resume buffer and extract all fields.
   */
  static async parseResume(buffer: Buffer, mimetype: string): Promise<ParsedResume> {
    const text = await this.extractText(buffer, mimetype);

    return {
      candidate_name: this.extractName(text),
      candidate_email: this.extractEmail(text),
      candidate_phone: this.extractPhone(text),
    };
  }
}
