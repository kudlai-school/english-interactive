/* Unit 4 · Happy Holidays! — спільне для сторінок теми: місяці, пори року, похвала. */
window.TOPIC = (function () {
  var seasons = {
    winter: { id: 'winter', en: 'Winter', uk: 'зима', icon: '❄️' },
    spring: { id: 'spring', en: 'Spring', uk: 'весна', icon: '🌷' },
    summer: { id: 'summer', en: 'Summer', uk: 'літо', icon: '☀️' },
    autumn: { id: 'autumn', en: 'Autumn', uk: 'осінь', icon: '🍁' }
  };
  var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var namesUk = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень',
    'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
  var seasonOf = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer',
    'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  var months = names.map(function (en, i) {
    return { id: en.toLowerCase(), en: en, uk: namesUk[i], n: i + 1, season: seasonOf[i] };
  });

  function audio(id) { return 'audio/' + id + '.m4a'; }

  function praise(right, total) {
    var share = total ? right / total : 0;
    if (share === 1) return 'Чудово! Усе правильно: ' + right + ' з ' + total + '. 🌟';
    if (share >= 0.75) return 'Дуже добре! Правильно ' + right + ' з ' + total + '.';
    if (share >= 0.5) return 'Непогано! Правильно ' + right + ' з ' + total + '. Можна пройти ще раз і покращити результат.';
    return 'Правильно ' + right + ' з ' + total + '. Повтори слова й спробуй ще раз — у тебе вийде!';
  }

  /* Програти звук без кнопки (після натискання дитини браузер це дозволяє). */
  var playing = null;
  function say(id) {
    if (playing) playing.pause();
    playing = new Audio(audio(id));
    var p = playing.play();
    if (p && p.catch) p.catch(function () {});
    return playing;
  }

  /* Невеликий блок-інструкція: англійською й підказка українською. */
  function intro(en, uk) {
    var el = Lesson.el;
    return el('div', { 'class': 'hh-intro' },
      el('p', { 'class': 'hh-intro-en', text: en }),
      el('p', { 'class': 'hh-intro-uk', text: uk }));
  }

  return {
    topic: 'Happy Holidays! (Unit 4)',
    seasons: seasons,
    seasonOrder: ['winter', 'spring', 'summer', 'autumn'],
    months: months,
    audio: audio,
    say: say,
    praise: praise,
    intro: intro
  };
})();
