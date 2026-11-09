import { useState } from 'react'
import { API_BASE_URL } from '@core/http/api'

type ScrapedField = {
  bestLabel: string
  tag: string
  type: string
  name: string
  id: string
  placeholder: string
  ariaLabel: string
  labelText: string
}

type ScrapeResult = {
  forms: Array<{
    index: number
    id: string
    name: string
    method: string
    action: string
    fields: ScrapedField[]
  }>
  unattachedFields: ScrapedField[]
}

export default function WebsiteFormInspector() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ScrapeResult | null>(null)

  async function handleInspect() {
    setError(null)
    setResult(null)
    const trimmed = url.trim()
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('Please enter a valid http(s) URL')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/tools/form-fields?url=${encodeURIComponent(trimmed)}`)
      if (!res.ok) {
        // Try to read backend error body for clarity
        try {
          const body = await res.json()
          throw new Error(body?.error || `Request failed with status ${res.status}`)
        } catch (_) {
          throw new Error(`Request failed with status ${res.status}`)
        }
      }
      const data: ScrapeResult = await res.json()
      setResult(data)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-search text-neutral-100" aria-hidden="true"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Website Form Inspector</h1>
          <p className="text-neutral-600 text-lg">Enter a webpage URL to list its form input fields.</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="mb-6">
          <label htmlFor="website-url" className="block text-sm font-medium text-neutral-900 mb-2">
            Website page URL
          </label>
          <div className="flex gap-3">
            <input
              id="website-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/page-with-form"
              className="w-full rounded-md border px-3 py-2 text-neutral-900 placeholder-neutral-500 bg-background focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              onClick={handleInspect}
              disabled={loading}
              className="rounded-md px-4 py-2 bg-primary text-neutral-100 font-semibold disabled:opacity-60"
            >
              {loading ? 'Checking…' : 'Check Fields'}
            </button>
          </div>
          {error && <p className="text-error mt-2">{error}</p>}
        </div>

        {result && (
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-list w-5 h-5 mr-2 text-neutral-600" aria-hidden="true"></i>
              Detected Fields
            </h2>
            <div className="space-y-6">
              {result.forms.map((form) => (
                <div key={form.index} className="bg-background p-4 rounded-md border">
                  <div className="mb-2 text-sm text-neutral-700">
                    <span className="font-medium">Form</span> #{form.index} {form.id ? `(id: ${form.id})` : ''} {form.name ? `(name: ${form.name})` : ''}
                  </div>
                  <ul className="list-disc pl-5">
                    {form.fields.map((f, idx) => (
                      <li key={`${form.index}-${idx}`} className="text-neutral-800">
                        <span className="font-medium">{f.bestLabel || f.name || f.id || '(unnamed field)'}</span>
                        <span className="text-neutral-600"> — tag: {f.tag}{f.type ? `, type: ${f.type}` : ''}{f.name ? `, name: ${f.name}` : ''}{f.id ? `, id: ${f.id}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              {result.unattachedFields.length > 0 && (
                <div className="bg-background p-4 rounded-md border">
                  <div className="mb-2 text-sm text-neutral-700 font-medium">Unattached Fields</div>
                  <ul className="list-disc pl-5">
                    {result.unattachedFields.map((f, idx) => (
                      <li key={`un-${idx}`} className="text-neutral-800">
                        <span className="font-medium">{f.bestLabel || f.name || f.id || '(unnamed field)'}</span>
                        <span className="text-neutral-600"> — tag: {f.tag}{f.type ? `, type: ${f.type}` : ''}{f.name ? `, name: ${f.name}` : ''}{f.id ? `, id: ${f.id}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

