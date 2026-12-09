for (const url of ['http://127.0.0.1:5000/api/health', 'http://127.0.0.1:4173']) {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch { /* retry startup */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error(`Timed out waiting for ${url}`);
}
