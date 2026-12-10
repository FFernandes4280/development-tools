import React, { useEffect, useRef } from 'react';
import monacoCss from 'monaco-editor/min/vs/editor/editor.main.css?inline';

/**
 * Builds a wrapper component that injects Monaco + component CSS into the
 * Shadow DOM root the web component is rendered in.
 *
 * @param {object} options
 * @param {React.ComponentType} options.Component The component to render.
 * @param {string} options.css Inline CSS of the component.
 * @param {string} options.tagName Custom element tag (used for the DOM-query fallback).
 * @param {string} options.styleId Id of the injected <style> for the component CSS.
 * @param {string} options.logPrefix Prefix used for console messages.
 */
export const createSafeWrapper = ({ Component, css, tagName, styleId, logPrefix }) => {
  const SafeWrapper = () => {
    const containerRef = useRef(null);
    const styleInjectedRef = useRef(false);

    useEffect(() => {
      if (styleInjectedRef.current) return;

      const injectStyles = () => {
        try {
          let currentNode = containerRef.current;
          let shadowRoot = null;

          while (currentNode) {
            if (currentNode.nodeType === Node.DOCUMENT_FRAGMENT_NODE && currentNode.host) {
              shadowRoot = currentNode;
              break;
            }
            currentNode = currentNode.parentNode || currentNode.host;
          }

          if (!shadowRoot) {
            shadowRoot = document.querySelector(tagName)?.shadowRoot;
          }

          if (!shadowRoot) {
            console.warn(`[${logPrefix}] Shadow DOM not found yet`);
            return false;
          }

          if (shadowRoot.querySelector(`#${styleId}`)) {
            styleInjectedRef.current = true;
            return true;
          }

          const monacoStyleEl = document.createElement('style');
          monacoStyleEl.id = 'monaco-editor-styles';
          monacoStyleEl.textContent = monacoCss;
          shadowRoot.insertBefore(monacoStyleEl, shadowRoot.firstChild);

          const styleEl = document.createElement('style');
          styleEl.id = styleId;
          styleEl.textContent = css;
          shadowRoot.insertBefore(styleEl, monacoStyleEl.nextSibling);

          console.log(`[${logPrefix}] ✓ Styles injected successfully`);
          styleInjectedRef.current = true;
          return true;
        } catch (err) {
          console.error(`[${logPrefix}] Failed to inject styles:`, err);
          return false;
        }
      };

      if (!injectStyles()) {
        [50, 100, 250, 500, 1000].forEach((delay) => {
          setTimeout(() => {
            if (!styleInjectedRef.current) {
              injectStyles();
            }
          }, delay);
        });
      }
    }, []);

    return (
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        {/* Inline style tags as fallback for non-Shadow-DOM scenarios */}
        <style dangerouslySetInnerHTML={{ __html: monacoCss }} />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <Component />
      </div>
    );
  };

  return SafeWrapper;
};
