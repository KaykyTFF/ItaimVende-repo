/**
 * Utilitario de escape HTML para prevencao contra XSS armazenado e refletido
 * em templates renderizados via innerHTML no frontend (OWASP A05:2025).
 */
(function (window) {
    'use strict';

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    window.ItaimEscapeHtml = escapeHtml;
})(window);
