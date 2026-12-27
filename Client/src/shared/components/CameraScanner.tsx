import { useEffect, useRef, useState } from 'react'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { Modal } from '@shared/components/ui/Modal'

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'data_matrix', 'qr_code'] as const
/** The same code in front of the camera is not a second scan until this has passed. */
const REPEAT_AFTER_MS = 1500

/** Scans barcodes with the phone or laptop camera, for when there is no scanner. */
export default function CameraScanner({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const handler = useRef(onScan)
  useEffect(() => {
    handler.current = onScan
  })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot use the camera here')
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
      })
      const video = videoRef.current
      if (stopped || !video) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      video.srcObject = stream
      await video.play()

      const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
      // Our own copy of the decoder, so scanning does not depend on another website.
      prepareZXingModule({ overrides: { locateFile: () => wasmUrl } })
      const detector = new BarcodeDetector({ formats: [...FORMATS] })
      let last = { code: '', at: 0 }
      while (!stopped) {
        const [found] = await detector.detect(video)
        const code = found?.rawValue
        if (code && !stopped) {
          const now = Date.now()
          if (code !== last.code || now - last.at > REPEAT_AFTER_MS) handler.current(code)
          last = { code, at: now }
        }
        await new Promise((next) => setTimeout(next, 120))
      }
    }

    start().catch((error: Error) => {
      if (stopped) return
      setProblem(
        error.name === 'NotAllowedError'
          ? 'The camera is blocked. Allow it for this site in the browser, then try again.'
          : error.message || 'The camera could not be started'
      )
    })
    return () => {
      stopped = true
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return (
    <Modal isOpen onClose={onClose} title="Scan with camera" subtitle="Hold the barcode inside the frame" icon="fa-solid fa-camera">
      {problem ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{problem}</p>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-black">
          <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden className="absolute inset-x-8 inset-y-[30%] rounded-lg border-2 border-white/80" />
        </div>
      )}
    </Modal>
  )
}
