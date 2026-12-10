import React, { useState, useRef, useEffect, useCallback } from 'react';
import { DiffEditor, loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import './DiffChecker.css';
import { prettifyJson } from './tools/jsonTools';

// Use the locally bundled Monaco (no CDN) – same setup as the JSON formatter
loader.config({ monaco });

const EDITOR_HEIGHT = 520;

const EMPTY_STATS = { added: 0, removed: 0, blocks: 0 };

const countLines = (change) => {
  // Monaco line ranges: end === 0 means "no lines on this side"
  const orig = change.originalEndLineNumber === 0
    ? 0
    : change.originalEndLineNumber - change.originalStartLineNumber + 1;
  const mod = change.modifiedEndLineNumber === 0
    ? 0
    : change.modifiedEndLineNumber - change.modifiedStartLineNumber + 1;
  return { orig, mod };
};

const DiffChecker = () => {
  const [language, setLanguage] = useState('json');
  const [sideBySide, setSideBySide] = useState(true);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [hasContent, setHasContent] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const diffEditorRef = useRef(null);
  const fileInputRef = useRef(null);
  const importTargetRef = useRef('original');
  const disposablesRef = useRef([]);

  const getSide = (side) => {
    const diffEditor = diffEditorRef.current;
    if (!diffEditor) return null;
    return side === 'original' ? diffEditor.getOriginalEditor() : diffEditor.getModifiedEditor();
  };

  const updateStats = useCallback(() => {
    const diffEditor = diffEditorRef.current;
    if (!diffEditor) return;

    const original = diffEditor.getOriginalEditor().getValue();
    const modified = diffEditor.getModifiedEditor().getValue();
    setHasContent(Boolean(original || modified));

    const changes = diffEditor.getLineChanges() || [];
    let added = 0;
    let removed = 0;
    changes.forEach((change) => {
      const { orig, mod } = countLines(change);
      removed += orig;
      added += mod;
    });
    setStats({ added, removed, blocks: changes.length });
  }, []);

  const handleMount = (diffEditor) => {
    diffEditorRef.current = diffEditor;

    disposablesRef.current.forEach((d) => d.dispose());
    disposablesRef.current = [
      diffEditor.onDidUpdateDiff(updateStats),
      diffEditor.getOriginalEditor().onDidChangeModelContent(() => setMessage({ type: '', text: '' })),
      diffEditor.getModifiedEditor().onDidChangeModelContent(() => setMessage({ type: '', text: '' }))
    ];
    updateStats();
  };

  useEffect(() => () => {
    disposablesRef.current.forEach((d) => d.dispose());
    disposablesRef.current = [];
  }, []);

  const setSideValue = (side, value) => {
    const editor = getSide(side);
    if (!editor) return;
    editor.pushUndoStop();
    editor.executeEdits('diff-checker', [{
      range: editor.getModel().getFullModelRange(),
      text: value
    }]);
    editor.pushUndoStop();
  };

  const handleFormat = () => {
    const results = ['original', 'modified'].map((side) => {
      const value = getSide(side)?.getValue() ?? '';
      if (!value.trim()) return { side, skipped: true };
      const { prettified, error } = prettifyJson(value, 2);
      return { side, prettified, error };
    });

    const failed = results.filter((r) => r.error);
    results.forEach((r) => {
      if (!r.skipped && !r.error) setSideValue(r.side, r.prettified);
    });

    if (failed.length) {
      const names = failed.map((r) => (r.side === 'original' ? 'Original' : 'Modified')).join(' and ');
      setMessage({ type: 'invalid', text: `✗ ${names}: ${failed[0].error}` });
    } else {
      setMessage({ type: 'valid', text: '✓ Both sides formatted' });
    }
  };

  const handleSwap = () => {
    const original = getSide('original')?.getValue() ?? '';
    const modified = getSide('modified')?.getValue() ?? '';
    setSideValue('original', modified);
    setSideValue('modified', original);
  };

  const handleClear = () => {
    setSideValue('original', '');
    setSideValue('modified', '');
    setMessage({ type: '', text: '' });
  };

  const handleCopy = (side) => {
    navigator.clipboard.writeText(getSide(side)?.getValue() ?? '');
  };

  const handleImportClick = (side) => {
    importTargetRef.current = side;
    fileInputRef.current?.click();
  };

  const handleFileImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setSideValue(importTargetRef.current, await file.text());
    } catch (err) {
      setMessage({ type: 'invalid', text: '✗ Failed to read file' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleNextChange = (direction) => {
    const diffEditor = diffEditorRef.current;
    if (!diffEditor) return;
    diffEditor.goToDiff(direction);
  };

  const identical = hasContent && stats.blocks === 0;

  return (
    <div className="diff-checker">
      <div className="controls-bar">
        <div className="header-left">
          <div className="section-label">Diff Checker</div>
          <div className="toolbar-links">
            <button type="button" className="btn-link" onClick={() => handleImportClick('original')} title="Import file into Original">
              Import Original
            </button>
            <button type="button" className="btn-link" onClick={() => handleImportClick('modified')} title="Import file into Modified">
              Import Modified
            </button>
          </div>
        </div>

        <div className="options-control">
          <label htmlFor="diff-language">Language:</label>
          <select
            id="diff-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="options-select"
          >
            <option value="json">JSON</option>
            <option value="plaintext">Plain text</option>
          </select>

          <label className="checkbox-label" title="Ignore leading/trailing whitespace on each line">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(e) => setIgnoreWhitespace(e.target.checked)}
            />
            Ignore whitespace
          </label>

          <label className="checkbox-label" title="Show differences side by side or inline">
            <input
              type="checkbox"
              checked={sideBySide}
              onChange={(e) => setSideBySide(e.target.checked)}
            />
            Side by side
          </label>

          {language === 'json' && (
            <button onClick={handleFormat} className="btn-action btn-primary" title="Format both sides as JSON">
              Format
            </button>
          )}

          <button onClick={handleSwap} className="btn-action btn-secondary" title="Swap Original and Modified">
            Swap
          </button>

          <button onClick={() => handleNextChange('previous')} className="btn-action btn-secondary" title="Previous difference">
            ↑
          </button>
          <button onClick={() => handleNextChange('next')} className="btn-action btn-secondary" title="Next difference">
            ↓
          </button>

          <button onClick={() => handleCopy('modified')} className="btn-action btn-secondary" title="Copy Modified content">
            Copy
          </button>

          <button onClick={handleClear} className="btn-action btn-secondary" title="Clear both editors">
            Clear
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        style={{ display: 'none' }}
        onChange={handleFileImport}
      />

      <div className="content">
        {sideBySide && (
          <div className="editor-labels">
            <span>Original</span>
            <span>Modified</span>
          </div>
        )}
        <div className="monaco-editor-wrapper">
          <DiffEditor
            height={`${EDITOR_HEIGHT}px`}
            language={language}
            original=""
            modified=""
            theme="vs-dark"
            onMount={handleMount}
            loading={<div style={{ color: '#fff', padding: '20px' }}>Loading editor...</div>}
            options={{
              originalEditable: true,
              renderSideBySide: sideBySide,
              ignoreTrimWhitespace: ignoreWhitespace,
              minimap: { enabled: false },
              fontSize: 14,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              renderOverviewRuler: true,
              enableSplitViewResizing: true
            }}
          />
          <div className="editor-status-bar">
            {message.text ? (
              <span className={`status-badge ${message.type}`}>{message.text}</span>
            ) : !hasContent ? (
              <span className="status-placeholder">Paste or import content on both sides to compare</span>
            ) : identical ? (
              <span className="status-badge valid">✓ No differences</span>
            ) : (
              <>
                <span className="status-badge added">+{stats.added} added</span>
                <span className="status-badge removed">−{stats.removed} removed</span>
                <span className="status-placeholder">
                  {stats.blocks} {stats.blocks === 1 ? 'change' : 'changes'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DiffChecker;
