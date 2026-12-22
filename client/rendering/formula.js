let mathJaxLoading;
function loadMathJax() {
  if (mathJaxLoading) return mathJaxLoading;
  if (window.MathJax?.tex2svgPromise) return Promise.resolve(window.MathJax);

  window.MathJax = { startup: { typeset: false }, svg: { fontCache: 'none' } };
  mathJaxLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js';
    script.async = true;
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(Error('Could not load the LaTeX renderer. Check your connection and retry.'));
    }
    const timeout = setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = async () => {
      try {
        await window.MathJax?.startup?.promise;
        if (!window.MathJax?.tex2svgPromise) {
          fail();
          return;
        }
        clearTimeout(timeout);
        resolve(window.MathJax);
      } catch {
        fail();
      }
    };
    document.head.append(script);
  }).catch((error) => {
    mathJaxLoading = null;
    throw error;
  });
  return mathJaxLoading;
}
export async function formula(t, font, ink) {
  const mathJax = await loadMathJax();
  let a = await mathJax.tex2svgPromise(t, { display: true }),
    s = a.querySelector('svg');
  if (!s || s.querySelector('[data-mml-node="merror"]')) throw Error('Check the formula syntax.');
  let v = s.getAttribute('viewBox').split(/\s+/).map(Number),
    h = font * 1.55,
    w = Math.max(1, (h * v[2]) / v[3]);
  if (!Number.isFinite(w)) throw Error('Invalid formula');
  s.setAttribute('width', w);
  s.setAttribute('height', h);
  s.setAttribute('color', ink);
  let bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(s)),
    str = '';
  for (let i = 0; i < bytes.length; i += 8192) str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { src: 'data:image/svg+xml;base64,' + btoa(str), w, h };
}
