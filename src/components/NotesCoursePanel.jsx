import React, { useEffect, useRef, useState } from 'react';
import { FileText, Upload, Sparkles, Loader2, X, Check } from 'lucide-react';

const MAX_NOTES_CHARS = 20000;
const MIN_NOTES_CHARS = 30;
const LEVELS = [
  { id: 'Beginner', bg: 'bg-sky' },
  { id: 'Intermediate', bg: 'bg-yellow' },
  { id: 'Advanced', bg: 'bg-green' },
];
const TIME_OPTIONS = [15, 30, 45, 60];

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileKind(file) {
  const name = (file?.name || '').toLowerCase();
  const type = (file?.type || '').toLowerCase();
  if (name.endsWith('.pdf') || type === 'application/pdf') return 'pdf';
  if (name.endsWith('.txt') || name.endsWith('.md') || type === 'text/plain' || type === 'text/markdown') {
    return 'text';
  }
  return null;
}

export default function NotesCoursePanel({
  languages = [],
  defaultLanguage = 'en-IN',
  onGenerateFromNotes,
  isGenerating = false,
  error = '',
}) {
  const fileInputRef = useRef(null);

  const [notes, setNotes] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [attachedTextMeta, setAttachedTextMeta] = useState(null);
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('Beginner');
  const [dailyMinutes, setDailyMinutes] = useState(30);
  const [language, setLanguage] = useState(defaultLanguage || 'en-IN');
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    if (defaultLanguage) setLanguage(defaultLanguage);
  }, [defaultLanguage]);

  const trimmedLength = notes.trim().length;
  const canSubmit = Boolean(pdfFile) || trimmedLength >= MIN_NOTES_CHARS;
  const activeFileMeta = pdfFile
    ? { name: pdfFile.name, size: pdfFile.size, isPdf: true }
    : attachedTextMeta
      ? { ...attachedTextMeta, isPdf: false }
      : null;

  async function processSelectedFile(file) {
    if (!file) return;
    setFileError('');

    const kind = getFileKind(file);
    if (!kind) {
      setFileError('Please choose a .pdf, .txt, or .md file.');
      return;
    }

    if (kind === 'pdf') {
      setPdfFile(file);
      setAttachedTextMeta(null);
      return;
    }

    try {
      const content = await file.text();
      setPdfFile(null);
      setAttachedTextMeta({ name: file.name, size: file.size });
      setNotes(content.slice(0, MAX_NOTES_CHARS));
    } catch {
      setFileError('Could not read that text file. Try pasting your notes below.');
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    processSelectedFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    processSelectedFile(file);
  }

  function handleClearFile() {
    setFileError('');
    setPdfFile(null);
    if (attachedTextMeta) {
      setAttachedTextMeta(null);
      setNotes('');
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit || isGenerating) return;
    onGenerateFromNotes?.({
      notes: notes.trim(),
      pdfFile,
      title: title.trim(),
      level,
      dailyMinutes,
      language,
    });
  }

  const displayedError = error || fileError;

  return (
    <form
      onSubmit={handleSubmit}
      className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-6"
    >
      <div className="space-y-1">
        <h2 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <FileText className="w-6 h-6 shrink-0" />
          <span>Build from your notes or PDF</span>
        </h2>
        <p className="text-sm font-semibold text-muted">
          Upload a syllabus, textbook chapter, or paste study notes to generate a structured quest.
        </p>
      </div>

      {/* File Upload Zone */}
      <div className="space-y-3">
        <input
          ref={fileInputRef}
          id="notes-file-upload"
          type="file"
          accept="application/pdf,.pdf,.txt,.md"
          onChange={handleFileChange}
          disabled={isGenerating}
          className="sr-only"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isGenerating) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-3 border-dashed border-ink p-5 transition-colors ${
            isDragging ? 'bg-sky/50' : 'bg-[#F6F7FC]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-sky border-3 border-ink flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5 text-ink" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-ink">
                  Drop a .pdf, .txt, or .md file here
                </p>
                <p className="text-xs font-semibold text-muted">
                  Text &amp; Markdown load right into the editor; PDFs are parsed with Sarvam Document AI.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => fileInputRef.current?.click()}
              className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose file
            </button>
          </div>

          {activeFileMeta && (
            <div className="mt-4 pt-3 border-t-2 border-ink/15 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface border-2 border-ink px-3 py-1 text-xs font-extrabold text-ink max-w-full">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[200px] sm:max-w-[280px]">
                    {activeFileMeta.name}
                  </span>
                  <span className="text-muted font-bold">
                    ({formatBytes(activeFileMeta.size)})
                  </span>
                </span>

                {activeFileMeta.isPdf && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-green border-2 border-ink px-2.5 py-1 text-xs font-extrabold text-ink">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    PDF attached — will extract with Sarvam Document AI
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={isGenerating}
                onClick={handleClearFile}
                aria-label="Remove attached file"
                className="tactile-btn bg-surface text-ink px-2.5 py-1 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Notes Textarea */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="notes-textarea" className="text-sm font-extrabold text-ink">
            Or paste study notes / syllabus / article excerpt
          </label>
          <span className="text-xs font-bold text-muted">
            {notes.length.toLocaleString()} / {MAX_NOTES_CHARS.toLocaleString()}
          </span>
        </div>
        <textarea
          id="notes-textarea"
          rows={6}
          maxLength={MAX_NOTES_CHARS}
          disabled={isGenerating}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Paste lecture notes, a syllabus outline, key concepts, or an article excerpt (at least 30 characters unless a PDF is attached)..."
          className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-3 text-sm font-semibold text-ink resize-y min-h-[140px]"
        />
        {!pdfFile && trimmedLength > 0 && trimmedLength < MIN_NOTES_CHARS && (
          <p className="text-xs font-bold text-muted">
            Add {MIN_NOTES_CHARS - trimmedLength} more character
            {MIN_NOTES_CHARS - trimmedLength === 1 ? '' : 's'} or attach a PDF to generate.
          </p>
        )}
      </div>

      {/* Optional Course Title */}
      <div className="space-y-2">
        <label htmlFor="notes-course-title" className="block text-sm font-extrabold text-ink">
          Course title <span className="text-muted font-bold">(optional)</span>
        </label>
        <input
          id="notes-course-title"
          type="text"
          disabled={isGenerating}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Operating Systems Unit 2, Microeconomics Crash Course"
          className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-2.5 text-sm font-bold text-ink"
        />
      </div>

      {/* Experience Level */}
      <div className="space-y-2">
        <span className="block text-sm font-extrabold text-ink">Experience level</span>
        <div className="grid grid-cols-3 gap-2.5">
          {LEVELS.map((lvl) => {
            const selected = level === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                disabled={isGenerating}
                onClick={() => setLevel(lvl.id)}
                className={`tactile-btn py-2.5 px-3 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  selected ? `${lvl.bg} text-ink` : 'bg-[#F6F7FC] text-ink'
                }`}
              >
                {selected && <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />}
                <span>{lvl.id}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Daily Study Time & Language */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="block text-sm font-extrabold text-ink">Daily study time</span>
          <div className="grid grid-cols-4 gap-2">
            {TIME_OPTIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                disabled={isGenerating}
                onClick={() => setDailyMinutes(mins)}
                className={`tactile-btn py-2.5 text-xs font-extrabold cursor-pointer ${
                  dailyMinutes === mins ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                }`}
              >
                {mins} min
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="notes-lang-select" className="block text-sm font-extrabold text-ink">
            Learning &amp; voice language
          </label>
          <select
            id="notes-lang-select"
            disabled={isGenerating}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-2.5 text-sm font-bold text-ink"
          >
            {languages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} — {lang.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="rounded-2xl bg-pink/20 border-3 border-ink px-4 py-3 text-sm font-bold text-ink"
        >
          {displayedError}
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={!canSubmit || isGenerating}
          className="tactile-btn tactile-btn-yellow bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating course...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate course from notes
            </>
          )}
        </button>
      </div>
    </form>
  );
}
