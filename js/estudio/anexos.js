/* Prepara imagens, PDF e textos no próprio aparelho antes de enviar à IA. */
(function () {
  'use strict';
  var MAX_IMAGE = 1100000;            /* tamanho em texto (base64) */
  var MAX_PDF = 2 * 1024 * 1024, MAX_TEXT = 12000;

  function dataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Não foi possível abrir esse arquivo.')); };
      reader.readAsDataURL(file);
    });
  }

  async function image(file) {
    var bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch (e) { throw new Error('Não foi possível abrir essa imagem. Use JPG, PNG ou WebP.'); }
    for (var side = 1280; side >= 480; side -= 200) {
      var scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; /* logotipo com fundo transparente não vira preto */
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      var src = canvas.toDataURL('image/jpeg', 0.82);
      if (src.length < MAX_IMAGE) return { name: file.name || 'foto.jpg', kind: 'image', src: src };
    }
    throw new Error('Essa imagem é grande demais.');
  }

  async function read(file) {
    var name = file.name || 'arquivo';
    if (/^image\//.test(file.type)) return image(file);
    if (file.type === 'application/pdf' || /\.pdf$/i.test(name)) {
      if (file.size > MAX_PDF) throw new Error('O PDF pode ter até 2 MB.');
      return { name: name, kind: 'pdf', data: (await dataUrl(file)).split(',')[1] };
    }
    if (/^text\//.test(file.type) || /\.(txt|md|csv)$/i.test(name)) {
      var text = (await file.text()).trim();
      if (!text) throw new Error('Esse arquivo está vazio.');
      if (text.length > MAX_TEXT) throw new Error('O arquivo de texto é longo demais. Cole só a parte importante.');
      return { name: name, kind: 'text', data: text };
    }
    throw new Error('Envie imagens, PDF ou texto. Documentos do Word podem ser salvos como PDF.');
  }

  /* Câmera do computador. No celular, "Tirar foto" abre a câmera do próprio aparelho. A permissão só é pedida aqui, no toque. */
  function live() { return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && matchMedia('(pointer:fine)').matches; }
  async function shoot() {
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 } }, audio: false }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'A câmera está bloqueada para este site. Libere nas configurações do navegador ou use “Escolher imagem”.' : 'Nenhuma câmera encontrada. Use “Escolher imagem”.'); }
    var T = window.LKS.tela;
    return new Promise(function (resolve) {
      var box = T.el('dialog', 'st-dialog is-small st-shot'), head = T.el('div', 'st-dialog-head'), body = T.el('div', 'st-dialog-body'), video = T.el('video'), taken = null;
      video.muted = true; video.playsInline = true; video.autoplay = true;
      video.setAttribute('aria-label', 'Imagem da câmera');
      video.srcObject = stream;
      head.append(T.el('h2', '', 'Tirar foto'), T.iconButton('i-close', 'Fechar', function () { box.close(); }));
      body.append(video, T.button('Tirar foto', function () {
        if (!video.videoWidth) return;
        var c = document.createElement('canvas');
        c.width = video.videoWidth; c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        c.toBlob(function (blob) { taken = new File([blob], 'foto.jpg', { type: 'image/jpeg' }); box.close(); }, 'image/jpeg', 0.9);
      }, 'btn btn-primary', 'i-camera'));
      box.append(head, body);
      box.addEventListener('close', function () { stream.getTracks().forEach(function (t) { t.stop(); }); box.remove(); resolve(taken); });
      document.body.append(box);
      box.showModal();
    });
  }

  window.LKS.anexos = {
    live: live,
    shoot: shoot,
    MAX: 3,
    read: read,
    payload: function (file) {
      return { name: file.name, kind: file.kind, data: file.kind === 'image' ? file.src.split(',')[1] : file.data };
    }
  };
})();
