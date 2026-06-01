import Swal from 'sweetalert2'

/**
 * Utility to preview documents in a unified way.
 * Handles PDFs, Images, and Microsoft Office formats by leveraging Google Docs Viewer for public URLs,
 * and base64 iframe injection for offline/private data URLs.
 */
export const previewDocument = async (
  url: string,
  mimeType: string,
  title: string = 'Document Preview'
) => {
  // Prevent Cloudinary 'fl_attachment' from forcing a download during preview
  const cleanUrl = url.startsWith('http') 
    ? url.replace(/\/fl_attachment(:[^/]*)?\//, '/')
         .replace(/fl_attachment(:[^/]*)?,/, '') 
         .replace(/,fl_attachment(:[^/]*)?/, '') 
    : url;

  const isImage = mimeType.startsWith('image/')
  const isPdf = mimeType === 'application/pdf'
  const isOfficeDoc = 
    mimeType.includes('officedocument') || 
    mimeType.includes('msword') || 
    mimeType.includes('excel') || 
    mimeType.includes('spreadsheetml') || 
    mimeType.includes('powerpoint') || 
    mimeType.includes('presentationml') ||
    mimeType.includes('csv')

  const isPublicUrl = cleanUrl.startsWith('http')

  const commonSwalConfig = {
    padding: '1.25rem',
    showCloseButton: true,
    showConfirmButton: false,
    customClass: {
      container: 'backdrop-blur-[2px]',
      popup: '!w-[95vw] md:!w-[85vw] lg:!w-[75vw] xl:!w-[65vw] !max-w-7xl !rounded-2xl !shadow-2xl !bg-white/95 backdrop-blur-md',
      title: '!text-left !text-xl !font-semibold !text-neutral-800 !px-2 !pb-4 !pt-2 !border-b !border-neutral-200/60 !mb-4',
      closeButton: '!top-5 !right-5 !bg-neutral-100 !text-neutral-500 hover:!bg-error/10 hover:!text-error !rounded-full transition-all duration-200 focus:!outline-none !w-8 !h-8 flex items-center justify-center'
    }
  }

  try {
    if (isImage) {
      await Swal.fire({
        ...commonSwalConfig,
        title: title,
        html: `
          <div class="relative w-full rounded-xl overflow-hidden bg-neutral-100/50 flex items-center justify-center p-4">
            <img src="${cleanUrl}" alt="${title}" class="max-w-full rounded-lg shadow-sm" style="max-height: 75vh; object-fit: contain; animation: fadeIn 0.3s ease-in-out;" />
          </div>
        `
      })
    } else if (isPdf && !isPublicUrl) {
      await Swal.fire({
        ...commonSwalConfig,
        title: title,
        html: `
          <div class="relative w-full rounded-xl overflow-hidden border border-neutral-200/60 shadow-inner bg-neutral-50" style="height: 80vh; min-height: 400px;">
            <iframe src="${cleanUrl}" class="w-full h-full border-none rounded-lg z-10 relative bg-white mix-blend-multiply" title="document preview"></iframe>
          </div>
        `
      })
    } else if ((isOfficeDoc || isPdf) && isPublicUrl) {
      const encodedUrl = encodeURIComponent(cleanUrl)
      const googleDocsUrl = `https://docs.google.com/viewer?url=${encodedUrl}&embedded=true`
      
      await Swal.fire({
        ...commonSwalConfig,
        title: title,
        html: `
          <div class="relative w-full rounded-xl overflow-hidden border border-neutral-200/60 shadow-inner bg-neutral-50" style="height: 80vh; min-height: 400px;">
            <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-60">
               <div class="animate-spin rounded-full h-10 w-10 border-4 border-neutral-200 border-t-primary mb-3"></div>
               <span class="text-sm font-medium text-neutral-500 tracking-wide">Loading Document...</span>
            </div>
            <iframe src="${googleDocsUrl}" class="absolute inset-0 w-full h-full border-none z-10 transition-opacity duration-300 opacity-0 bg-transparent" title="document preview" onload="this.style.opacity='1';"></iframe>
          </div>
        `
      })
    } else {
      // If it's not a supported native preview type or office document, we should not attempt to open it in a new window 
      // because the browser will just download it, which confuses the user since they clicked "Preview".
      await Swal.fire({
        title: 'Preview Not Available',
        text: 'This file format cannot be previewed in the browser. Please use the download button to view it locally.',
        icon: 'info',
        confirmButtonText: 'OK',
        confirmButtonColor: '#10b981'
      })
    }
  } catch (error) {
    console.error('Error previewing document:', error)
    await Swal.fire({
      title: 'Preview Failed',
      text: 'Failed to open document preview. It may be an unsupported format.',
      icon: 'error',
      confirmButtonText: 'OK'
    })
  }
}
