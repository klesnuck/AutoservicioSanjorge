import { useEffect, useRef } from 'react';

/**
 * Detecta lecturas de pistola de código de barras USB (modo teclado HID).
 * Las pistolas escriben los caracteres muy rápido (< 65ms entre teclas) y terminan con Enter.
 * Si el usuario está escribiendo manualmente en un input, no interfiere con la escritura normal.
 */
export default function useBarcodeScanner(onScan, { enabled = true, minLength = 2, maxIntervalMs = 65 } = {}) {
  const onScanRef = useRef(onScan);
  const bufferRef = useRef('');
  const lastTimeRef = useRef(0);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (e) => {
      // Ignorar combinaciones con Ctrl/Alt/Meta
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const target = e.target;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const now = Date.now();
      const elapsed = now - lastTimeRef.current;

      if (e.key === 'Enter') {
        const scanned = bufferRef.current.trim();
        bufferRef.current = '';
        lastTimeRef.current = 0;

        // Si vino de una ráfaga rápida de escáner (y no está dentro de otro input que ya maneja Enter)
        if (scanned.length >= minLength && elapsed <= maxIntervalMs * 2 && !isEditable) {
          e.preventDefault();
          onScanRef.current?.(scanned);
        }
        return;
      }

      // Solo caracteres imprimibles de longitud 1
      if (e.key.length === 1) {
        if (elapsed > maxIntervalMs) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
        lastTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, minLength, maxIntervalMs]);
}
