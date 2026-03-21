import { Router } from 'express';
import puppeteer from 'puppeteer';

const router = Router();

type RawField = {
  tag?: string;
  type?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  ariaLabel?: string;
  labelText?: string;
  formAction?: string;
  formId?: string;
  formName?: string;
};

type RawForm = {
  index?: number;
  id?: string;
  name?: string;
  method?: string;
  action?: string;
  fields?: RawField[];
};

type ScrapeResult = {
  forms?: RawForm[];
  unattachedFields?: RawField[];
};

function pickBestLabel(candidate: {
  labelText?: string;
  ariaLabel?: string;
  placeholder?: string;
  name?: string;
  id?: string;
}): string {
  const { labelText, ariaLabel, placeholder, name, id } = candidate;
  return (
    (labelText && labelText.trim()) ||
    (ariaLabel && ariaLabel.trim()) ||
    (placeholder && placeholder.trim()) ||
    (name && name.trim()) ||
    (id && id.trim()) ||
    ''
  );
}

async function scrapeFormFields(targetUrl: string, options: { navigationTimeoutMs?: number; waitAfterLoadMs?: number } = {}) {
  const navigationTimeoutMs = options.navigationTimeoutMs || 30000;
  const waitAfterLoadMs = options.waitAfterLoadMs || 1000;

  const launchOptions: { headless: boolean; args: string[]; executablePath?: string } = {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  };
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  const browser = await puppeteer.launch(launchOptions);
  const page = await browser.newPage();
  try {
    page.setDefaultNavigationTimeout(navigationTimeoutMs);
    await page.goto(targetUrl, { waitUntil: ['load', 'domcontentloaded', 'networkidle2'] });
    await new Promise((resolve) => setTimeout(resolve, waitAfterLoadMs));

    const results = await page.evaluate(`(() => {
      const getLabelTextForField = (field) => {
        const id = field.getAttribute('id');
        if (id) {
          const lbl = document.querySelector('label[for="' + CSS.escape(id) + '"]');
          if (lbl) {
            const text = lbl.innerText || lbl.textContent || '';
            if (text.trim()) return text.trim();
          }
        }
        let parent = field.parentElement;
        while (parent) {
          if (parent.tagName && parent.tagName.toLowerCase() === 'label') {
            const text = parent.innerText || parent.textContent || '';
            if (text.trim()) return text.trim();
          }
          parent = parent.parentElement;
        }
        return '';
      };

      const extractFieldInfo = (field) => {
        const tag = field.tagName.toLowerCase();
        const type = (field.getAttribute('type') || '').toLowerCase();
        const name = field.getAttribute('name') || '';
        const id = field.getAttribute('id') || '';
        const placeholder = field.getAttribute('placeholder') || '';
        const ariaLabel = field.getAttribute('aria-label') || '';
        const labelText = getLabelTextForField(field);
        const form = field.form || null;
        const formAction = form ? (form.getAttribute('action') || '') : '';
        const formId = form ? (form.getAttribute('id') || '') : '';
        const formName = form ? (form.getAttribute('name') || '') : '';
        return { tag, type, name, id, placeholder, ariaLabel, labelText, formAction, formId, formName };
      };

      const fields = Array.from(document.querySelectorAll('input, select, textarea'))
        .filter((el) => {
          const tag = el.tagName.toLowerCase();
          if (tag === 'input') {
            const t = (el.getAttribute('type') || '').toLowerCase();
            if (['submit', 'reset', 'button', 'image', 'file', 'hidden'].includes(t)) return false;
          }
          return true;
        })
        .map((el) => extractFieldInfo(el));

      const forms = Array.from(document.forms).map((f, idx) => {
        const action = f.getAttribute('action') || '';
        const method = (f.getAttribute('method') || 'GET').toUpperCase();
        const id = f.getAttribute('id') || '';
        const name = f.getAttribute('name') || '';
        const fieldsInForm = fields.filter(
          (fld) => fld.formId === id || fld.formName === name || (f.contains && fld.id && f.contains(document.getElementById(fld.id)))
        );
        return { index: idx, id, name, action, method, fields: fieldsInForm };
      });

      const unattachedFields = fields.filter((fld) => !fld.formId && !fld.formName);

      return { forms, unattachedFields };
    })()`) as ScrapeResult;

    const normalizedForms = Array.isArray(results?.forms) ? results.forms : [];
    const normalizedUnattached = Array.isArray(results?.unattachedFields) ? results.unattachedFields : [];

    const normalized = {
      forms: normalizedForms.map((form: RawForm) => ({
        index: form.index || 0,
        id: form.id || '',
        name: form.name || '',
        method: form.method || '',
        action: form.action || '',
        fields: (Array.isArray(form.fields) ? form.fields : []).map((f: RawField) => ({
          bestLabel: pickBestLabel(f),
          tag: f.tag || '',
          type: f.type || '',
          name: f.name || '',
          id: f.id || '',
          placeholder: f.placeholder || '',
          ariaLabel: f.ariaLabel || '',
          labelText: f.labelText || '',
        })),
      })),
      unattachedFields: normalizedUnattached.map((f: RawField) => ({
        bestLabel: pickBestLabel(f),
        tag: f.tag || '',
        type: f.type || '',
        name: f.name || '',
        id: f.id || '',
        placeholder: f.placeholder || '',
        ariaLabel: f.ariaLabel || '',
        labelText: f.labelText || '',
      })),
    };

    return normalized;
  } finally {
    await browser.close();
  }
}

router.get('/form-fields', async (req, res) => {
  try {
    const target = String(req.query.url || '').trim();
    if (!/^https?:\/\//i.test(target)) {
      res.status(400).json({ error: 'Invalid or missing url parameter.' });
      return;
    }
    // Basic diagnostics in logs to help identify 500s
    console.log('[tools] scraping url:', target);
    const data = await scrapeFormFields(target);
    res.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[tools] scrape error:', message, err);
    res.status(500).json({ error: message });
  }
});

export default router;


