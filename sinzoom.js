// Evita que la app se amplíe (zoom) con varios toques o al pellizcar la pantalla.
// · Android / Chrome: lo hace el viewport (user-scalable=no) y el CSS (touch-action: manipulation).
// · iPhone: Safari ignora "user-scalable=no", por eso se bloquean aquí el pellizco y el doble toque.
(function () {
  var no = function (e) { e.preventDefault(); };
  document.addEventListener('gesturestart', no, { passive: false });
  document.addEventListener('gesturechange', no, { passive: false });
  document.addEventListener('gestureend', no, { passive: false });
  // pellizco con dos dedos
  document.addEventListener('touchmove', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // doble toque rápido (menos de 300 ms) fuera de campos de texto
  var ultimo = 0;
  document.addEventListener('touchend', function (e) {
    var ahora = Date.now();
    if (ahora - ultimo < 300 && !(e.target.closest && e.target.closest('input, textarea, select'))) { e.preventDefault(); if (e.target.click) e.target.click(); }
    ultimo = ahora;
  }, { passive: false });
})();
