import '@testing-library/jest-dom/vitest';
// jsdom has no modal dialog implementation. Real dialog behavior is covered in Chromium.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
