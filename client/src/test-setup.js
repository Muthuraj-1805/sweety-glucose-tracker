import '@testing-library/jest-dom/vitest';
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.matchMedia ??= () => ({ matches:false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
globalThis.IntersectionObserver ??= class { observe() {} disconnect() {} };
HTMLCanvasElement.prototype.getContext = () => null;
