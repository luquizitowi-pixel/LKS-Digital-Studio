/* Mensagem de voz: o navegador ouve e transforma a fala em texto. */
(function () {
  'use strict';
  var Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
  var LIMIT = 120; /* segundos */
  var active = null;
  var ERRORS = {
    'not-allowed': 'O microfone está bloqueado. Libere o microfone para este site nas configurações do navegador.',
    'service-not-allowed': 'O microfone está bloqueado neste navegador.',
    'audio-capture': 'Nenhum microfone foi encontrado.',
    'network': 'Sem internet para entender a sua voz.'
  };

  /* on: { text(texto), time(segundos), end(aviso) } */
  function start(on) {
    if (active || !Engine) return;
    var me = active = { said: '', now: '', silent: 0 };
    var began = Date.now();
    var clock = setInterval(function () {
      var seconds = Math.floor((Date.now() - began) / 1000);
      on.time(seconds);
      if (seconds >= LIMIT) stop();
    }, 500);
    function all() { return (me.said + ' ' + me.now).trim(); }
    function finish(message) {
      if (active !== me) return;
      active = null;
      clearInterval(clock);
      on.end(message || '');
    }
    /* cada frase é uma escuta curta: o modo contínuo repete palavras no Android */
    function listen() {
      var rec = me.rec = new Engine();
      rec.lang = 'pt-BR';
      rec.interimResults = true;
      rec.onresult = function (e) {
        if (active !== me) return;
        me.now = Array.prototype.map.call(e.results, function (r) { return r[0].transcript; }).join('');
        on.text(all());
      };
      rec.onerror = function (e) { if (ERRORS[e.error]) finish(ERRORS[e.error]); };
      rec.onend = function () {
        me.silent = me.now ? 0 : me.silent + 1;
        me.said = all();
        me.now = '';
        if (active !== me) return;
        if (me.stopping || me.silent > 1) return finish(me.said ? '' : 'Não ouvi nada. Toque no microfone e fale de novo.');
        listen();
      };
      try { rec.start(); } catch (e) { finish('Não foi possível ligar o microfone.'); }
    }
    me.finish = finish;
    listen();
  }
  function stop() {
    var me = active;
    if (!me) return;
    me.stopping = true;
    me.finish('');
    try { me.rec.stop(); } catch (e) { /* já parou */ }
  }

  window.LKS.voz = { supported: Boolean(Engine), start: start, stop: stop, active: function () { return Boolean(active); } };
})();
