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
          <div class="flex flex-col w-full">
            <div class="flex items-center justify-center flex-wrap gap-2 mb-3 bg-neutral-50 p-2 rounded-xl border border-neutral-200/60 shadow-sm select-none">
              <button id="btn-rotate-ccw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-undo"></i> Rotate CCW
              </button>
              <button id="btn-rotate-cw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-redo"></i> Rotate CW
              </button>
              <span class="text-neutral-300 font-light mx-1">|</span>
              <button id="btn-zoom-out" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none" title="Zoom Out">
                <i class="fas fa-search-minus"></i>
              </button>
              <span id="zoom-level" class="text-xs text-neutral-600 font-bold min-w-[45px] text-center select-none">100%</span>
              <button id="btn-zoom-in" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none" title="Zoom In">
                <i class="fas fa-search-plus"></i>
              </button>
              <span class="text-neutral-300 font-light mx-1">|</span>
              <button id="btn-reset" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-sync-alt"></i> Reset
              </button>
            </div>
            <div id="preview-image-container" class="relative w-full rounded-xl overflow-hidden bg-neutral-100/50 flex items-center justify-center p-4 select-none" style="height: 65vh; min-height: 350px;">
              <div id="preview-image-wrapper" class="transition-transform duration-200 ease-out cursor-grab active:cursor-grabbing" style="transform-origin: center center;">
                <img src="${cleanUrl}" alt="${title}" class="max-w-full rounded-lg shadow-sm pointer-events-none" style="max-height: 60vh; object-fit: contain; animation: fadeIn 0.3s ease-in-out;" />
              </div>
            </div>
          </div>
        `,
        didOpen: (popup) => {
          let rotation = 0;
          let zoom = 1;
          let translateX = 0;
          let translateY = 0;
          let isDragging = false;
          let startX = 0;
          let startY = 0;

          const wrapper = popup.querySelector('#preview-image-wrapper') as HTMLElement;
          const container = popup.querySelector('#preview-image-container') as HTMLElement;
          const zoomLevel = popup.querySelector('#zoom-level') as HTMLElement;

          const updateTransform = (animate = true) => {
            if (wrapper) {
              if (animate) {
                wrapper.style.transition = 'transform 0.15s ease-out';
              } else {
                wrapper.style.transition = 'none';
              }
              wrapper.style.transform = `translate(${translateX}px, ${translateY}px) rotate(${rotation}deg) scale(${zoom})`;
            }
            if (zoomLevel) {
              zoomLevel.innerText = `${Math.round(zoom * 100)}%`;
            }
          };

          // Rotate CCW
          popup.querySelector('#btn-rotate-ccw')?.addEventListener('click', () => {
            rotation -= 90;
            updateTransform();
          });

          // Rotate CW
          popup.querySelector('#btn-rotate-cw')?.addEventListener('click', () => {
            rotation += 90;
            updateTransform();
          });

          // Zoom Out
          popup.querySelector('#btn-zoom-out')?.addEventListener('click', () => {
            zoom = Math.max(zoom - 0.2, 0.2);
            updateTransform();
          });

          // Zoom In
          popup.querySelector('#btn-zoom-in')?.addEventListener('click', () => {
            zoom = Math.min(zoom + 0.2, 5.0);
            updateTransform();
          });

          // Reset
          popup.querySelector('#btn-reset')?.addEventListener('click', () => {
            rotation = 0;
            zoom = 1;
            translateX = 0;
            translateY = 0;
            updateTransform();
          });

          // Drag / Pan Logic
          let cleanup = () => {};
          if (container && wrapper) {
            const onDown = (clientX: number, clientY: number) => {
              isDragging = true;
              startX = clientX - translateX;
              startY = clientY - translateY;
              wrapper.style.transition = 'none';
            };

            const onMove = (clientX: number, clientY: number) => {
              if (!isDragging) return;
              translateX = clientX - startX;
              translateY = clientY - startY;
              updateTransform(false);
            };

            const onUp = () => {
              isDragging = false;
            };

            const handleMouseDown = (e: MouseEvent) => {
              e.preventDefault();
              onDown(e.clientX, e.clientY);
            };

            const handleMouseMove = (e: MouseEvent) => {
              onMove(e.clientX, e.clientY);
            };

            container.addEventListener('mousedown', handleMouseDown);
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', onUp);

            // Touch support for mobile
            const handleTouchStart = (e: TouchEvent) => {
              if (e.touches.length === 1) {
                onDown(e.touches[0].clientX, e.touches[0].clientY);
              }
            };

            const handleTouchMove = (e: TouchEvent) => {
              if (e.touches.length === 1) {
                onMove(e.touches[0].clientX, e.touches[0].clientY);
              }
            };

            container.addEventListener('touchstart', handleTouchStart, { passive: true });
            container.addEventListener('touchmove', handleTouchMove, { passive: true });
            container.addEventListener('touchend', onUp);

            // Wheel Zoom support
            const handleWheel = (e: WheelEvent) => {
              e.preventDefault();
              const zoomFactor = 1.1;
              if (e.deltaY < 0) {
                zoom = Math.min(zoom * zoomFactor, 5.0);
              } else {
                zoom = Math.max(zoom / zoomFactor, 0.2);
              }
              updateTransform();
            };
            container.addEventListener('wheel', handleWheel, { passive: false });

            // Setup cleanup to avoid window event leaks
            cleanup = () => {
              window.removeEventListener('mousemove', handleMouseMove);
              window.removeEventListener('mouseup', onUp);
            };
          }
          const extendedPopup = popup as HTMLElement & { _panCleanup?: () => void };
          extendedPopup._panCleanup = cleanup;
        },
        willClose: (popup) => {
          const extendedPopup = popup as HTMLElement & { _panCleanup?: () => void };
          if (extendedPopup._panCleanup) {
            extendedPopup._panCleanup();
          }
        }
      })
    } else if (isPdf && !isPublicUrl) {
      await Swal.fire({
        ...commonSwalConfig,
        title: title,
        html: `
          <div class="flex flex-col w-full">
            <div class="flex items-center justify-center flex-wrap gap-2 mb-3 bg-neutral-50 p-2 rounded-xl border border-neutral-200/60 shadow-sm select-none">
              <button id="btn-pdf-rotate-ccw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-undo"></i> Rotate CCW
              </button>
              <button id="btn-pdf-rotate-cw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-redo"></i> Rotate CW
              </button>
              <span class="text-neutral-300 font-light mx-1">|</span>
              <button id="btn-pdf-reset" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-sync-alt"></i> Reset
              </button>
            </div>
            <div id="pdf-container" class="relative w-full rounded-xl overflow-hidden border border-neutral-200/60 shadow-inner bg-neutral-50 flex items-center justify-center" style="height: 70vh; min-height: 400px;">
              <iframe id="pdf-iframe" src="${cleanUrl}" class="w-full h-full border-none rounded-lg z-10 relative bg-white transition-transform duration-200 ease-in-out" style="transform-origin: center center;" title="document preview"></iframe>
            </div>
          </div>
        `,
        didOpen: (popup) => {
          let rotation = 0;
          const container = popup.querySelector('#pdf-container') as HTMLElement;
          const iframe = popup.querySelector('#pdf-iframe') as HTMLElement;

          const updatePdfTransform = () => {
            if (!container || !iframe) return;
            const w = container.clientWidth;
            const h = container.clientHeight;

            if (rotation % 180 === 90) {
              iframe.style.width = `${h}px`;
              iframe.style.height = `${w}px`;
            } else {
              iframe.style.width = '100%';
              iframe.style.height = '100%';
            }
            iframe.style.transform = `rotate(${rotation}deg)`;
          };

          popup.querySelector('#btn-pdf-rotate-ccw')?.addEventListener('click', () => {
            rotation = (rotation - 90) % 360;
            updatePdfTransform();
          });

          popup.querySelector('#btn-pdf-rotate-cw')?.addEventListener('click', () => {
            rotation = (rotation + 90) % 360;
            updatePdfTransform();
          });
          
          popup.querySelector('#btn-pdf-reset')?.addEventListener('click', () => {
            rotation = 0;
            updatePdfTransform();
          });

          setTimeout(updatePdfTransform, 50);
        }
      })
    } else if ((isOfficeDoc || isPdf) && isPublicUrl) {
      const encodedUrl = encodeURIComponent(cleanUrl)
      const googleDocsUrl = `https://docs.google.com/viewer?url=${encodedUrl}&embedded=true`
      
      await Swal.fire({
        ...commonSwalConfig,
        title: title,
        html: `
          <div class="flex flex-col w-full">
            <div class="flex items-center justify-center flex-wrap gap-2 mb-3 bg-neutral-50 p-2 rounded-xl border border-neutral-200/60 shadow-sm select-none">
              <button id="btn-pdf-rotate-ccw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-undo"></i> Rotate CCW
              </button>
              <button id="btn-pdf-rotate-cw" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-redo"></i> Rotate CW
              </button>
              <span class="text-neutral-300 font-light mx-1">|</span>
              <button id="btn-pdf-reset" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer focus:outline-none">
                <i class="fas fa-sync-alt"></i> Reset
              </button>
            </div>
            <div id="pdf-container" class="relative w-full rounded-xl overflow-hidden border border-neutral-200/60 shadow-inner bg-neutral-50 flex items-center justify-center" style="height: 70vh; min-height: 400px;">
              <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-60">
                 <div class="animate-spin rounded-full h-10 w-10 border-4 border-neutral-200 border-t-primary mb-3"></div>
                 <span class="text-sm font-medium text-neutral-500 tracking-wide">Loading Document...</span>
              </div>
              <iframe id="pdf-iframe" src="${googleDocsUrl}" class="absolute inset-0 w-full h-full border-none z-10 transition-opacity duration-300 opacity-0 bg-transparent" title="document preview" onload="this.style.opacity='1';" style="transform-origin: center center; transition: transform 0.2s ease-in-out;"></iframe>
            </div>
          </div>
        `,
        didOpen: (popup) => {
          let rotation = 0;
          const container = popup.querySelector('#pdf-container') as HTMLElement;
          const iframe = popup.querySelector('#pdf-iframe') as HTMLElement;

          const updatePdfTransform = () => {
            if (!container || !iframe) return;
            const w = container.clientWidth;
            const h = container.clientHeight;

            if (rotation % 180 === 90) {
              iframe.style.width = `${h}px`;
              iframe.style.height = `${w}px`;
            } else {
              iframe.style.width = '100%';
              iframe.style.height = '100%';
            }
            iframe.style.transform = `rotate(${rotation}deg)`;
          };

          popup.querySelector('#btn-pdf-rotate-ccw')?.addEventListener('click', () => {
            rotation = (rotation - 90) % 360;
            updatePdfTransform();
          });

          popup.querySelector('#btn-pdf-rotate-cw')?.addEventListener('click', () => {
            rotation = (rotation + 90) % 360;
            updatePdfTransform();
          });
          
          popup.querySelector('#btn-pdf-reset')?.addEventListener('click', () => {
            rotation = 0;
            updatePdfTransform();
          });

          setTimeout(updatePdfTransform, 50);
        }
      })
    } else {
      // If it's not a supported native preview type or office document, we should not attempt to open it in a new window 
      // because the browser will just download it, which confuses the user since they clicked "Preview".
      await Swal.fire({
        title: 'Preview Not Available',
        text: 'This file format cannot be previewed in the browser. Please use the download button to view it locally.',
        icon: 'info',
        confirmButtonText: 'OK',
        confirmButtonColor: 'var(--color-primary)'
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
