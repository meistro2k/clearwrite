export const OVERLAY_CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
  color: #0F172A;
  -webkit-font-smoothing: antialiased;
}

* {
  box-sizing: border-box;
}

.cw-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483640;
  overflow: hidden;
}

.cw-underline {
  position: fixed;
  pointer-events: none;
  border-radius: 2px;
  transition: background-color 120ms ease;
}

.cw-underline-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2.5px;
  border-radius: 2px;
}

.cw-underline.is-active {
  background-color: var(--cw-tint, rgba(225, 29, 72, 0.1));
}

.cw-popover {
  position: fixed;
  pointer-events: auto;
  width: 316px;
  max-width: calc(100vw - 24px);
  background: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 10px;
  box-shadow: 0 10px 26px -6px rgba(15, 23, 42, 0.16), 0 3px 10px -2px rgba(15, 23, 42, 0.07);
  z-index: 2147483645;
  overflow: hidden;
  animation: cw-pop-in 110ms cubic-bezier(0.16, 1, 0.3, 1);
}

.cw-popover.is-compact {
  width: max-content;
  min-width: 140px;
  max-width: min(300px, calc(100vw - 24px));
}

@keyframes cw-pop-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.cw-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid #F1F5F9;
  background: #F8FAFC;
}

.cw-badge-group {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.cw-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.cw-category {
  font-size: 12px;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: #0F172A;
}

.cw-kind {
  font-size: 11px;
  font-weight: 500;
  color: #64748B;
  background: #E2E8F0;
  padding: 1px 6px;
  border-radius: 999px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cw-close-btn {
  border: none;
  background: transparent;
  color: #64748B;
  cursor: pointer;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  line-height: 1;
}

.cw-close-btn:hover {
  background: #E2E8F0;
  color: #0F172A;
}

.cw-card-body {
  padding: 8px 10px;
}

.cw-message {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: #334155;
}

.cw-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.cw-sug-btn {
  border: 1px solid #CBD5E1;
  background: #FFFFFF;
  color: #0F172A;
  font-size: 12.5px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 7px;
  cursor: pointer;
  transition: all 100ms ease;
  max-width: 100%;
  text-align: left;
  word-break: break-word;
}

.cw-sug-btn:hover {
  border-color: #0F9D7A;
  background: #ECFDF5;
  color: #065F46;
}

.cw-sug-btn.is-primary {
  background: #0F9D7A;
  border-color: #0F9D7A;
  color: #FFFFFF;
}

.cw-sug-btn.is-primary:hover {
  background: #0B7F63;
  border-color: #0B7F63;
  color: #FFFFFF;
}

.cw-sug-btn.is-remove {
  border-color: #FECDD3;
  background: #FFF1F2;
  color: #BE123C;
}

.cw-sug-btn.is-remove:hover {
  background: #FFE4E6;
}

.cw-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-top: 1px solid #F1F5F9;
  background: #FAFAF9;
}

.cw-footer-left {
  display: flex;
  align-items: center;
  gap: 2px;
}

.cw-ghost-btn {
  border: none;
  background: transparent;
  color: #64748B;
  font-size: 11px;
  font-weight: 550;
  padding: 4px 6px;
  border-radius: 5px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.cw-ghost-btn:hover {
  background: #E2E8F0;
  color: #0F172A;
}

.cw-ai-trigger {
  border: 1px solid #DDD6FE;
  background: #F5F3FF;
  color: #6D28D9;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 7px;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.cw-ai-trigger:hover {
  background: #EDE9FE;
  border-color: #A78BFA;
}

.cw-ai-panel {
  padding: 10px 12px 12px;
  border-top: 1px solid #EDE9FE;
  background: #FAF5FF;
}

.cw-tone-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 8px;
}

.cw-tone-chip {
  border: 1px solid #DDD6FE;
  background: #FFFFFF;
  color: #5B21B6;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 8px;
  border-radius: 999px;
  cursor: pointer;
}

.cw-tone-chip:hover,
.cw-tone-chip.is-selected {
  background: #7C3AED;
  border-color: #7C3AED;
  color: #FFFFFF;
}

.cw-ai-result {
  background: #FFFFFF;
  border: 1px solid #DDD6FE;
  border-radius: 8px;
  padding: 9px 10px;
  font-size: 12.5px;
  line-height: 1.45;
  color: #1E293B;
  margin-bottom: 8px;
  white-space: pre-wrap;
}

.cw-ai-note {
  font-size: 11px;
  color: #64748B;
  margin: 0 0 8px;
}

.cw-ai-error {
  font-size: 12px;
  color: #B91C1C;
  background: #FEF2F2;
  border: 1px solid #FECACA;
  border-radius: 8px;
  padding: 8px 10px;
  margin-bottom: 6px;
}

.cw-ai-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.cw-selection-pill {
  position: fixed;
  pointer-events: auto;
  z-index: 2147483644;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid #C4B5FD;
  background: #FFFFFF;
  color: #6D28D9;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
  animation: cw-pop-in 100ms ease-out;
}

.cw-selection-pill:hover {
  background: #7C3AED;
  border-color: #7C3AED;
  color: #FFFFFF;
}
`;
