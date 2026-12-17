import React, { useState, useEffect, useRef, useCallback } from "react";
import DOMPurify from "dompurify";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  X,
  Download,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Loader2,
  AlertCircle,
  History,
  Share2,
  Activity,
  FileWarning,
  Copy,
  Check,
  Maximize,
  StickyNote,
  FolderArchive,
} from "lucide-react";
import { fileService, resolveBackendApiUrl } from "../services/file.service.js";
import {
  getFileVisualMeta,
  formatBytes,
  triggerAuthorizedFileDownload,
} from "../utils/fileHelpers.js";
import { showToast } from "../../../shared/utils/toast.js";
import { formatDate } from "../../../shared/utils/formatDate.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Embedded PDF Canvas Viewer using pdfjs-dist with page navigation, page count, zoom, and fullscreen.
 */
const PdfCanvasViewer = ({ streamUrl }) => {
  const canvasRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState("");
  const renderTaskRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();

    const loadPdf = async () => {
      setLoadingPdf(true);
      setPdfError("");
      try {
        const buffer = await fileService.fetchAuthorizedStreamBuffer(
          streamUrl,
          abortController.signal
        );
        if (cancelled) return;
        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        const doc = await loadingTask.promise;
        if (cancelled) {
          doc.destroy?.();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages || 1);
        setPageNum(1);
      } catch (err) {
        if (!cancelled && err.name !== "AbortError") {
          setPdfError(err.message || "Could not render PDF document");
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };

    if (streamUrl) {
      loadPdf();
    }

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [streamUrl]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let active = true;

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const page = await pdfDoc.getPage(pageNum);
        if (!active) return;

        const viewport = page.getViewport({ scale, rotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        const outputScale = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;

        const task = page.render({
          canvasContext: context,
          transform,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn("PDF page render error:", err?.message);
        }
      }
    };

    renderPage();

    return () => {
      active = false;
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, pageNum, scale, rotation]);

  if (loadingPdf) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-2 text-slate-300">
        <Loader2 size={28} className="animate-spin text-indigo-400" />
        <p className="text-xs font-medium">Loading PDF document...</p>
      </div>
    );
  }

  if (pdfError) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-2 text-rose-300 p-6 text-center">
        <AlertCircle size={30} />
        <p className="text-xs font-semibold">{pdfError}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full">
      {/* PDF Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-800/90 border-b border-slate-700 text-xs text-slate-200 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="font-semibold">
            Page{" "}
            <input
              type="number"
              min={1}
              max={numPages}
              value={pageNum}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 1 && v <= numPages) setPageNum(v);
              }}
              className="w-12 px-1.5 py-0.5 mx-1 rounded bg-slate-900 border border-slate-600 text-center text-xs font-bold text-white"
            />
            of {numPages}
          </span>
          <button
            type="button"
            disabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            className="p-1.5 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            title="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut size={15} />
          </button>
          <span className="w-12 text-center font-bold">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer ml-1"
            title="Rotate page"
          >
            <RotateCw size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable Canvas Viewport */}
      <div className="flex-1 overflow-auto p-6 flex justify-center items-start bg-slate-900/95">
        <canvas
          ref={canvasRef}
          className="shadow-2xl rounded-lg bg-white max-w-none"
        />
      </div>
    </div>
  );
};

/**
 * Multi-Sheet Scrollable Spreadsheet Viewer (XLS, XLSX, CSV)
 */
const SpreadsheetViewer = ({ sheets = [] }) => {
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [filterText, setFilterText] = useState("");

  const sheet = sheets[activeSheetIdx] || { name: "Sheet1", rows: [], totalRows: 0, totalCols: 0 };
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0) || sheet.totalCols || 1;

  const colLetter = (idx) => {
    let s = "";
    let n = idx;
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s;
      n = Math.floor(n / 26) - 1;
    }
    return s;
  };

  const filteredRows = filterText.trim()
    ? rows.filter((r, idx) =>
        idx === 0 ||
        r.some((c) =>
          String(c).toLowerCase().includes(filterText.trim().toLowerCase())
        )
      )
    : rows;

  return (
    <div className="flex flex-col h-full w-full bg-white text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 bg-slate-50 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {sheets.map((s, idx) => (
            <button
              key={s.name || idx}
              type="button"
              onClick={() => setActiveSheetIdx(idx)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                idx === activeSheetIdx
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter rows..."
            className="px-3 py-1 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <span className="text-[11px] text-slate-500 font-semibold whitespace-nowrap">
            {sheet.totalRows} rows × {sheet.totalCols} cols
          </span>
        </div>
      </div>

      {sheet.truncated && (
        <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] font-medium text-amber-800">
          Showing first 500 rows × 50 columns for smooth preview performance. Download to view the complete workbook.
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {filteredRows.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            This sheet has no matching rows.
          </div>
        ) : (
          <table className="border-collapse text-xs w-max min-w-full">
            <thead className="sticky top-0 z-10 bg-slate-100">
              <tr>
                <th className="sticky left-0 z-20 bg-slate-200 border border-slate-300 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 w-10 text-center">
                  #
                </th>
                {Array.from({ length: maxCols }, (_, colIdx) => (
                  <th
                    key={colIdx}
                    className="border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-600 text-left min-w-28"
                  >
                    {colLetter(colIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className={
                    rowIdx === 0
                      ? "bg-indigo-50/70 font-bold text-slate-900"
                      : "hover:bg-slate-50"
                  }
                >
                  <td className="sticky left-0 bg-slate-100 border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 text-center">
                    {rowIdx + 1}
                  </td>
                  {Array.from({ length: maxCols }, (_, colIdx) => (
                    <td
                      key={colIdx}
                      className="border border-slate-200 px-3 py-1.5 text-xs text-slate-700 whitespace-nowrap max-w-xs truncate"
                      title={String(row[colIdx] ?? "")}
                    >
                      {String(row[colIdx] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/**
 * Interactive Slide Deck Previewer (PPT & PPTX)
 */
const PresentationSlideViewer = ({ slides = [], warning = "" }) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const current = slides[slideIdx] || { slideNumber: 1, title: "Empty Slide", blocks: [], notes: "" };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight") setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === "ArrowLeft") setSlideIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length]);

  if (!slides.length) {
    return (
      <div className="p-12 text-center text-xs text-slate-300">
        No readable slides found in this presentation.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 text-slate-100">
      {warning && (
        <div className="px-4 py-1.5 bg-amber-500/20 border-b border-amber-500/30 text-[11px] text-amber-200">
          {warning}
        </div>
      )}

      <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700 text-xs shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={slideIdx <= 0}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft size={14} />
            <span>Prev</span>
          </button>
          <span className="font-bold px-2">
            Slide {slideIdx + 1} of {slides.length}
          </span>
          <button
            type="button"
            disabled={slideIdx >= slides.length - 1}
            onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Slide outline strip */}
        <div className="hidden md:block w-52 border-r border-slate-700 bg-slate-850 overflow-y-auto p-2 space-y-1.5 shrink-0">
          {slides.map((s, idx) => (
            <button
              key={s.slideNumber || idx}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`w-full text-left p-2.5 rounded-lg border text-[11px] transition-all cursor-pointer ${
                idx === slideIdx
                  ? "bg-primary/20 border-primary text-white font-bold"
                  : "bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <span className="text-[10px] text-indigo-400 font-bold block">
                Slide {idx + 1}
              </span>
              <span className="line-clamp-2">{s.title}</span>
            </button>
          ))}
        </div>

        {/* Active Slide Stage */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center gap-4">
          <div className="w-full max-w-3xl aspect-video bg-white text-slate-900 rounded-2xl shadow-2xl p-8 sm:p-10 flex flex-col justify-between border border-slate-200 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug">
                  {current.title}
                </h3>
                <span className="text-xs font-bold text-primary bg-indigo-50 px-2.5 py-1 rounded-full shrink-0">
                  #{slideIdx + 1}
                </span>
              </div>
              {current.blocks?.length > 0 ? (
                <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5">
                  {current.blocks.map((block, bIdx) => (
                    <li key={bIdx} className="leading-relaxed">
                      {block}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Visual slide with no additional text bullets.
                </p>
              )}
            </div>
          </div>

          {current.notes && (
            <div className="w-full max-w-3xl p-3 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-300 flex items-start gap-2">
              <StickyNote size={15} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-300 block mb-0.5">
                  Speaker Notes
                </span>
                <p className="leading-relaxed">{current.notes}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Production Document Preview Modal supporting PDF, Images, SVG, DOC/DOCX/RTF, XLS/XLSX/CSV,
 * PPT/PPTX, TXT, Video, ZIP, and safe Unsupported fallback.
 */
export const FilePreviewModal = ({
  file,
  siblingImages = [],
  onSelectFile,
  onClose,
  onOpenVersions,
  onOpenShare,
  onOpenActivity,
}) => {
  const containerRef = useRef(null);
  const [previewData, setPreviewData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Image controls
  const [imgZoom, setImgZoom] = useState(1);
  const [imgFit, setImgFit] = useState(true);
  const [imgRotate, setImgRotate] = useState(0);
  const [imgBlobUrl, setImgBlobUrl] = useState("");
  const [copiedText, setCopiedText] = useState(false);

  const fileId = file?.id || file?._id;

  const loadPreview = useCallback(async () => {
    if (!file) return;
    if (file.source === "task" && file.url) {
      // Legacy task attachment direct fallback
      setPreviewData({
        mode: getFileVisualMeta(file).category === "image" ? "image" : "unsupported",
        directUrl: file.url,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        canDownload: true,
      });
      return;
    }

    setLoading(true);
    setError("");
    setPreviewData(null);
    setImgZoom(1);
    setImgFit(true);
    setImgRotate(0);

    try {
      const res = await fileService.previewFile(fileId);
      setPreviewData(res?.preview || null);
    } catch (err) {
      setError(err?.message || "Could not load file preview");
    } finally {
      setLoading(false);
    }
  }, [file, fileId]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  // Fetch authorized image blob when mode === 'image' so private images never fail auth
  useEffect(() => {
    let active = true;
    let createdUrl = "";
    const abortCtrl = new AbortController();

    const fetchImg = async () => {
      if (!previewData || previewData.mode !== "image") {
        setImgBlobUrl("");
        return;
      }
      if (previewData.directUrl) {
        setImgBlobUrl(previewData.directUrl);
        return;
      }
      try {
        const buf = await fileService.fetchAuthorizedStreamBuffer(
          previewData.streamUrl,
          abortCtrl.signal
        );
        if (!active) return;
        const blob = new Blob([buf], {
          type: previewData.mimeType || "image/png",
        });
        createdUrl = URL.createObjectURL(blob);
        setImgBlobUrl(createdUrl);
      } catch {
        if (active && previewData.signedUrl) {
          setImgBlobUrl(previewData.signedUrl);
        }
      }
    };

    fetchImg();

    return () => {
      active = false;
      abortCtrl.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [previewData]);

  // Keyboard Escape & Fullscreen sync
  useEffect(() => {
    if (!file) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        onClose?.();
      }
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, [file, onClose]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  if (!file) return null;

  const meta = getFileVisualMeta(file);
  const Icon = meta.icon;
  const canDownload = previewData
    ? previewData.canDownload !== false
    : file.permissions?.canDownload !== false;

  const currentImageIdx = siblingImages.findIndex(
    (img) => (img.id || img._id) === fileId
  );

  const handleDownload = async () => {
    try {
      await triggerAuthorizedFileDownload(file, previewData?.downloadUrl);
    } catch (err) {
      showToast.error(err, "Failed to download file");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.name}`}
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        onClick={(e) => e.stopPropagation()}
        className={`bg-slate-900 text-white flex flex-col overflow-hidden shadow-2xl border border-slate-700/80 transition-all ${
          isFullscreen
            ? "w-screen h-screen rounded-none"
            : "w-full max-w-6xl h-[90vh] rounded-3xl"
        }`}
      >
        {/* Top Preview Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.bg}`}>
              <Icon size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-white truncate max-w-xs sm:max-w-md">
                  {file.name}
                </h3>
                {file.currentVersion > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                    v{file.currentVersion}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {formatBytes(file.sizeBytes)} • {file.author || "Team Member"}
                {file.project?.name ? ` • ${file.project.name}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {file.source !== "task" && onOpenVersions && (
              <button
                type="button"
                onClick={() => onOpenVersions(file)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                title="Version history"
              >
                <History size={14} />
                <span>Versions</span>
              </button>
            )}
            {file.source !== "task" &&
              (file.permissions?.canShare || file.permissions?.canManagePermissions) &&
              onOpenShare && (
                <button
                  type="button"
                  onClick={() => onOpenShare(file)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  title="Share & permissions"
                >
                  <Share2 size={14} />
                  <span>Share</span>
                </button>
              )}
            {file.source !== "task" && onOpenActivity && (
              <button
                type="button"
                onClick={() => onOpenActivity(file)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                title="Activity log"
              >
                <Activity size={15} />
              </button>
            )}
            {canDownload && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-xs font-bold text-white cursor-pointer"
                title="Download original file"
              >
                <Download size={14} />
                <span className="hidden sm:inline">Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Main Preview Viewport */}
        <div className="flex-1 min-h-0 flex items-center justify-center bg-slate-950 relative overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 size={32} className="animate-spin text-indigo-400" />
              <p className="text-xs font-medium">Preparing secure preview...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center max-w-md">
              <AlertCircle size={36} className="text-amber-400" />
              <p className="text-sm font-bold text-white">Preview unavailable</p>
              <p className="text-xs text-slate-400">{error}</p>
              {canDownload && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="mt-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Download File Instead</span>
                </button>
              )}
            </div>
          ) : previewData?.mode === "pdf" ? (
            <PdfCanvasViewer streamUrl={previewData.streamUrl} />
          ) : previewData?.mode === "image" ? (
            <div className="flex flex-col h-full w-full">
              <div className="flex items-center justify-between px-4 py-2 bg-slate-800/90 border-b border-slate-700 text-xs">
                <div className="flex items-center gap-2">
                  {siblingImages.length > 1 && currentImageIdx >= 0 && (
                    <>
                      <button
                        type="button"
                        disabled={currentImageIdx <= 0}
                        onClick={() => onSelectFile?.(siblingImages[currentImageIdx - 1])}
                        className="p-1.5 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                        title="Previous image"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="font-semibold">
                        {currentImageIdx + 1} / {siblingImages.length}
                      </span>
                      <button
                        type="button"
                        disabled={currentImageIdx >= siblingImages.length - 1}
                        onClick={() => onSelectFile?.(siblingImages[currentImageIdx + 1])}
                        className="p-1.5 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                        title="Next image"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImgFit(false);
                      setImgZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))));
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer"
                    title="Zoom out"
                  >
                    <ZoomOut size={15} />
                  </button>
                  <span className="w-12 text-center font-bold">
                    {imgFit ? "Fit" : `${Math.round(imgZoom * 100)}%`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setImgFit(false);
                      setImgZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer"
                    title="Zoom in"
                  >
                    <ZoomIn size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImgFit(true);
                      setImgZoom(1);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-[11px] font-semibold cursor-pointer"
                    title="Fit to screen"
                  >
                    <Maximize size={13} className="inline mr-1" />
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgRotate((r) => (r + 90) % 360)}
                    className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer"
                    title="Rotate"
                  >
                    <RotateCw size={15} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto flex items-center justify-center p-6">
                {imgBlobUrl ? (
                  <img
                    src={imgBlobUrl}
                    alt={file.name}
                    style={{
                      transform: `scale(${imgFit ? 1 : imgZoom}) rotate(${imgRotate}deg)`,
                    }}
                    className={`transition-transform duration-150 rounded-xl shadow-2xl ${
                      imgFit ? "max-h-full max-w-full object-contain" : "max-w-none"
                    }`}
                  />
                ) : (
                  <Loader2 size={28} className="animate-spin text-indigo-400" />
                )}
              </div>
            </div>
          ) : previewData?.mode === "svg_sanitized" ? (
            <div className="w-full h-full overflow-auto p-8 flex flex-col items-center justify-center bg-slate-100">
              <div className="mb-3 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                Sanitized Safe SVG Preview (scripts stripped)
              </div>
              <div
                className="max-w-full max-h-[70vh] bg-white p-6 rounded-2xl shadow-lg border border-slate-200"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(previewData.svgContent || "", {
                    USE_PROFILES: { svg: true },
                    FORBID_TAGS: ["script", "foreignObject", "iframe", "object", "embed"],
                  }),
                }}
              />
            </div>
          ) : previewData?.mode === "html_document" ? (
            <div className="w-full h-full overflow-y-auto bg-slate-100 p-4 sm:p-8 flex justify-center">
              <div className="w-full max-w-4xl bg-white text-slate-800 rounded-2xl shadow-lg p-6 sm:p-10 border border-slate-200 h-fit">
                <div
                  className="prose prose-sm max-w-none [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-5 [&_h2]:mb-2 [&_p]:mb-3 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(previewData.html || "<p>Empty document.</p>", {
                      FORBID_TAGS: ["script", "iframe", "object", "embed", "style"],
                    }),
                  }}
                />
              </div>
            </div>
          ) : previewData?.mode === "text_document" ||
            previewData?.mode === "legacy_document" ||
            previewData?.mode === "text" ? (
            <div className="flex flex-col w-full h-full bg-white text-slate-800">
              {previewData.warning && (
                <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 font-medium">
                  {previewData.warning}
                </div>
              )}
              <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs shrink-0">
                <span className="font-semibold text-slate-600">
                  {previewData.lineCount ? `${previewData.lineCount} lines` : "Document Text"}
                  {previewData.truncated ? " (truncated for preview)" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(previewData.text || "");
                    setCopiedText(true);
                    setTimeout(() => setCopiedText(false), 1500);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                >
                  {copiedText ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                  <span>{copiedText ? "Copied" : "Copy Text"}</span>
                </button>
              </div>
              <pre className="flex-1 overflow-auto p-6 text-xs sm:text-sm font-mono leading-relaxed whitespace-pre-wrap text-slate-800">
                {previewData.text || ""}
              </pre>
            </div>
          ) : previewData?.mode === "spreadsheet" ? (
            <SpreadsheetViewer sheets={previewData.sheets || []} />
          ) : previewData?.mode === "presentation" ? (
            <PresentationSlideViewer
              slides={previewData.slides || []}
              warning={previewData.warning}
            />
          ) : previewData?.mode === "video" ? (
            <div className="w-full h-full flex items-center justify-center p-4 bg-black">
              <video
                src={resolveBackendApiUrl(previewData.streamUrl)}
                controls
                playsInline
                controlsList={canDownload ? undefined : "nodownload"}
                className="max-h-full max-w-full rounded-xl shadow-2xl outline-none"
              >
                Your browser does not support embedded video playback.
              </video>
            </div>
          ) : previewData?.mode === "archive" ? (
            <div className="w-full h-full flex flex-col bg-white text-slate-800">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <FolderArchive size={16} className="text-orange-600" />
                  <span>ZIP Archive Contents ({previewData.totalEntries} entries)</span>
                </div>
                {previewData.truncated && (
                  <span className="text-amber-700 font-medium">Showing first 300 entries</span>
                )}
              </div>
              <div className="flex-1 overflow-auto p-4">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                      <th className="py-2 px-3">Path</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Uncompressed Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(previewData.entries || []).map((entry, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-800">{entry.name}</td>
                        <td className="py-2 px-3 text-slate-500">
                          {entry.dir ? "Folder" : "File"}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-600 font-semibold">
                          {entry.dir ? "—" : formatBytes(entry.size)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-10 text-center max-w-md space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-slate-800 text-slate-300 flex items-center justify-center">
                <FileWarning size={32} />
              </div>
              <h4 className="text-base font-bold text-white">
                In-Browser Preview Unavailable
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                {previewData?.message ||
                  "This file format cannot be previewed directly inside the browser."}
              </p>
              <div className="p-3 rounded-2xl bg-slate-800/80 border border-slate-700 w-full text-left text-xs space-y-1">
                <p>
                  <span className="text-slate-400">Name:</span>{" "}
                  <span className="font-semibold text-white">{file.name}</span>
                </p>
                <p>
                  <span className="text-slate-400">Size:</span>{" "}
                  <span className="font-semibold text-white">
                    {formatBytes(file.sizeBytes)}
                  </span>
                </p>
                <p>
                  <span className="text-slate-400">Modified:</span>{" "}
                  <span className="font-semibold text-white">
                    {formatDate(file.lastModifiedAt || file.date)}
                  </span>
                </p>
              </div>
              {canDownload && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download size={15} />
                  <span>Download File</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FilePreviewModal;
