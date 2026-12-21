'use strict';
(function () {
  var COMMON = ['password','123456','123456789','12345678','12345','1234567','qwerty','abc123','football','monkey','letmein','dragon','111111','baseball','iloveyou','trustno1','sunshine','master','welcome','shadow','ashley','michael','ninja','mustang','password1','password123','admin','login','princess','solo','starwars','freedom','hello','world','computer','internet','soccer','hockey','killer','george','charlie','aa123456','donald','freedom1','whatever','qazwsx','superman','batman','india','cricket','sachin','rohit','virat','mahesh','kumar','toufiq','allah','mohammed','mohammad','786786','123123','654321','987654321','11111111','000000','121212','123321','666666','7777777','88888888','pokemon','naruto','lol123','passw0rd','p@ssw0rd','secret','summer','winter','spring','autumn','orange','banana','purple','yellow','green123'];
  var DICTIONARY = ['password','welcome','secret','dragon','monkey','football','cricket','india','love','happy','sunshine','master','shadow','superman','batman','computer','internet','admin','login','hello','world','summer','winter','orange','banana','purple','yellow','freedom','princess','killer','hockey','soccer','baseball','charlie','george','michael','ashley','ninja','mustang','starwars','pokemon','naruto','family','friend','school','college','student','teacher','mother','father','sister','brother','husband','house','home','king','queen','prince','tiger','lion','eagle','horse','battery','staple','correct','simple','strong','power','magic','golden','silver','diamond','crystal','thunder','lightning','warrior','hunter','ranger','falcon','wolf','bear','shark','cobra','viper','storm','cloud','rain','river','ocean','mountain','forest','garden','flower','rose','lotus','jasmine'];
  var KEYBOARD_ROWS = ['1234567890','qwertyuiop','asdfghjkl','zxcvbnm','!@#$%^&*()'];
  var SCENARIOS = [
    { name: 'Online attack, rate-limited login page', rate: 100 / 3600, rateText: '100 guesses per hour' },
    { name: 'Online attack, no rate limit', rate: 10, rateText: '10 guesses per second' },
    { name: 'Offline attack, slow hash (bcrypt style)', rate: 10000, rateText: '10,000 guesses per second' },
    { name: 'Offline attack, fast hash (MD5 style, GPU rig)', rate: 10000000000, rateText: '10 billion guesses per second' }
  ];

  function charsetInfo(pw) {
    var sets = [
      { id: 'lower', name: 'Lowercase letters (a-z)', size: 26, test: /[a-z]/ },
      { id: 'upper', name: 'Uppercase letters (A-Z)', size: 26, test: /[A-Z]/ },
      { id: 'digit', name: 'Digits (0-9)', size: 10, test: /[0-9]/ },
      { id: 'symbol', name: 'Symbols and punctuation', size: 33, test: /[^a-zA-Z0-9\s]/ },
      { id: 'space', name: 'Spaces (passphrase style)', size: 1, test: /\s/ }
    ];
    var pool = 0;
    sets.forEach(function (s) { s.used = s.test.test(pw); if (s.used) pool += s.size; });
    // Non-ASCII characters widen the pool a little.
    var hasNonAscii = /[^\x00-\x7F]/.test(pw);
    if (hasNonAscii) pool += 50;
    return { sets: sets, pool: pool, hasNonAscii: hasNonAscii };
  }

  function normalizeLeet(s) {
    var map = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
    return s.toLowerCase().split('').map(function (c) { return map[c] || c; }).join('');
  }

  function findSequences(pw) {
    var found = [];
    var lower = pw.toLowerCase();
    for (var i = 0; i < lower.length; i++) {
      var run = 1, dir = 0;
      for (var j = i + 1; j < lower.length; j++) {
        var diff = lower.charCodeAt(j) - lower.charCodeAt(j - 1);
        var bothAlnum = /[a-z0-9]/.test(lower[j]) && /[a-z0-9]/.test(lower[j - 1]);
        if (!bothAlnum || (diff !== 1 && diff !== -1)) break;
        if (dir === 0) dir = diff;
        if (diff !== dir) break;
        run++;
      }
      if (run >= 3) { found.push(lower.slice(i, i + run)); i += run - 1; }
    }
    return found;
  }

  function findKeyboardWalks(pw) {
    var lower = pw.toLowerCase();
    var found = [];
    KEYBOARD_ROWS.forEach(function (row) {
      var reversed = row.split('').reverse().join('');
      [row, reversed].forEach(function (r) {
        for (var len = Math.min(lower.length, r.length); len >= 4; len--) {
          for (var i = 0; i + len <= r.length; i++) {
            var piece = r.slice(i, i + len);
            if (lower.indexOf(piece) !== -1 && found.indexOf(piece) === -1) found.push(piece);
          }
        }
      });
    });
    // Keep only the longest walks (drop pieces contained in a longer one).
    return found.filter(function (p) {
      return !found.some(function (q) { return q !== p && q.indexOf(p) !== -1; });
    });
  }

  function findRepeats(pw) {
    var issues = [];
    var runMatch = pw.match(/(.)\1{2,}/g);
    if (runMatch) issues.push({ type: 'char-run', detail: runMatch.join(', ') });
    for (var len = 2; len <= Math.floor(pw.length / 2); len++) {
      var unit = pw.slice(0, len);
      var repeated = unit.repeat(Math.ceil(pw.length / len)).slice(0, pw.length);
      if (repeated === pw && pw.length >= len * 2) {
        issues.push({ type: 'pattern-repeat', detail: unit });
        break;
      }
    }
    return issues;
  }

  function analyze(pw) {
    var result = {
      length: pw.length, pool: 0, rawEntropy: 0, adjustedEntropy: 0,
      score: 0, label: 'No password yet', percent: 0,
      isCommon: false, dictionaryWords: [], sequences: [], keyboardWalks: [],
      repeats: [], penalties: [], tips: [], sets: []
    };
    if (!pw) return result;
    var info = charsetInfo(pw);
    result.pool = info.pool;
    result.sets = info.sets;
    result.rawEntropy = info.pool > 1 ? pw.length * Math.log2(info.pool) : 0;

    var lower = pw.toLowerCase();
    var leet = normalizeLeet(pw);
    result.isCommon = COMMON.indexOf(lower) !== -1 || COMMON.indexOf(leet) !== -1;
    result.dictionaryWords = DICTIONARY.filter(function (w) {
      return w.length >= 4 && (lower.indexOf(w) !== -1 || leet.indexOf(w) !== -1);
    });
    result.sequences = findSequences(pw);
    result.keyboardWalks = findKeyboardWalks(pw);
    result.repeats = findRepeats(pw);

    var adjusted = result.rawEntropy;
    function penalize(bits, reason) {
      if (bits > 0) { adjusted -= bits; result.penalties.push({ bits: Math.round(bits), reason: reason }); }
    }
    if (result.isCommon) {
      adjusted = Math.min(adjusted, 8);
      result.penalties.push({ bits: 0, reason: 'This is a very common password found in breach lists, so entropy is capped near zero.' });
    } else {
      result.dictionaryWords.forEach(function (w) {
        penalize(Math.min(14, w.length * 2), 'Contains the dictionary word "' + w + '", which attackers try early.');
      });
    }
    result.sequences.forEach(function (s) {
      penalize(4 + (s.length - 3) * 2, 'Contains the sequence "' + s + '".');
    });
    result.keyboardWalks.forEach(function (s) {
      penalize(5 + (s.length - 4) * 2, 'Contains the keyboard walk "' + s + '".');
    });
    result.repeats.forEach(function (r) {
      penalize(8, r.type === 'char-run'
        ? 'Repeats the same character in a row ("' + r.detail + '").'
        : 'The whole password is the pattern "' + r.detail + '" repeated.');
    });
    if (/^(19|20)\d{2}$/.test(pw) || /(19|20)\d{2}/.test(pw)) {
      penalize(4, 'Contains what looks like a year, which is easy to guess.');
    }
    result.adjustedEntropy = Math.max(0, adjusted);

    var e = result.adjustedEntropy;
    if (result.isCommon || e < 28) { result.score = 0; result.label = 'Very weak'; }
    else if (e < 40) { result.score = 1; result.label = 'Weak'; }
    else if (e < 60) { result.score = 2; result.label = 'Fair'; }
    else if (e < 80) { result.score = 3; result.label = 'Strong'; }
    else { result.score = 4; result.label = 'Very strong'; }
    result.percent = Math.min(100, Math.round(e / 100 * 100));

    if (pw.length < 12) result.tips.push('Use at least 12 characters. Length helps more than clever symbols.');
    if (result.isCommon) result.tips.push('Never use a common password. Attackers try these first, in seconds.');
    if (result.dictionaryWords.length) result.tips.push('Avoid single dictionary words. A passphrase of 4 or more unrelated words is much stronger.');
    if (result.sequences.length || result.keyboardWalks.length) result.tips.push('Avoid sequences (abc, 123) and keyboard walks (qwerty, asdf).');
    if (result.repeats.length) result.tips.push('Avoid repeating the same character or pattern.');
    var usedCount = info.sets.filter(function (s) { return s.used; }).length;
    if (usedCount < 3) result.tips.push('Mix lowercase, uppercase, digits and symbols to widen the character pool.');
    if (!result.tips.length) result.tips.push('This looks strong. Use a unique password for every account and turn on two-factor authentication.');
    result.tips.push('Never reuse this password on another site. A password manager makes unique passwords easy.');
    return result;
  }

  function crackTimes(adjustedEntropy) {
    var guesses = Math.pow(2, Math.max(0, adjustedEntropy - 1));
    return SCENARIOS.map(function (s) {
      return { name: s.name, rateText: s.rateText, seconds: guesses / s.rate };
    });
  }

  function formatDuration(seconds) {
    if (!isFinite(seconds)) return 'longer than the age of the universe';
    if (seconds < 1) return 'instantly';
    var units = [
      ['year', 365.25 * 24 * 3600], ['month', 30.44 * 24 * 3600], ['day', 24 * 3600],
      ['hour', 3600], ['minute', 60], ['second', 1]
    ];
    for (var i = 0; i < units.length; i++) {
      if (seconds >= units[i][1]) {
        var value = seconds / units[i][1];
        if (units[i][0] === 'year' && value > 1e12) return 'trillions of years';
        var text = value >= 1000 ? Math.round(value).toLocaleString('en-IN') : String(Math.round(value * 10) / 10);
        return 'about ' + text + ' ' + units[i][0] + (value >= 2 ? 's' : '');
      }
    }
    return 'instantly';
  }

  var CHAR_CLASSES = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digit: '0123456789',
    symbol: '!@#$%^&*()-_=+[]{};:,.<>?/'
  };

  function secureRandomInt(max) {
    var limit = Math.floor(4294967296 / max) * max;
    var buf = new Uint32Array(1);
    var value;
    do {
      window.crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }

  function generatePassword(length, classes) {
    var chosen = classes.filter(function (c) { return CHAR_CLASSES[c]; });
    if (!chosen.length) throw new Error('Select at least one character type.');
    if (length < chosen.length) throw new Error('Length is too short for the selected character types.');
    var pool = chosen.map(function (c) { return CHAR_CLASSES[c]; }).join('');
    var chars = [];
    chosen.forEach(function (c) {
      var set = CHAR_CLASSES[c];
      chars.push(set[secureRandomInt(set.length)]);
    });
    while (chars.length < length) chars.push(pool[secureRandomInt(pool.length)]);
    for (var i = chars.length - 1; i > 0; i--) {
      var j = secureRandomInt(i + 1);
      var tmp = chars[i]; chars[i] = chars[j]; chars[j] = tmp;
    }
    return chars.join('');
  }

  // ---------- UI ----------
  function $(id) { return document.getElementById(id); }
  var ICON_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="#9fe3ae" stroke-width="2"/><path d="M8 12.5 L11 15.5 L16.5 9" fill="none" stroke="#9fe3ae" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_BAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="#ff9c9c" stroke-width="2"/><path d="M9 9 L15 15 M15 9 L9 15" stroke="#ff9c9c" stroke-width="2.4" stroke-linecap="round"/></svg>';
  var ICON_WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 L22 20 H2 Z" fill="none" stroke="#ffd479" stroke-width="2" stroke-linejoin="round"/><path d="M12 10 V14" stroke="#ffd479" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17" r="1.3" fill="#ffd479"/></svg>';
  var METER_COLORS = ['#d64545', '#e07b39', '#e3c341', '#7bc96f', '#3fae5a'];

  function listItem(icon, text, cls) {
    var li = document.createElement('li');
    var span = document.createElement('span');
    span.innerHTML = icon;
    var label = document.createElement('span');
    label.textContent = text;
    if (cls) label.className = cls;
    li.appendChild(span);
    li.appendChild(label);
    return li;
  }

  function render(pw) {
    var r = analyze(pw);
    $('strengthLabel').textContent = pw ? r.label : 'No password yet';
    $('scoreText').textContent = pw ? 'Score ' + r.score + ' of 4' : '';
    var bar = $('meterBar');
    bar.style.width = r.percent + '%';
    bar.style.background = METER_COLORS[r.score];
    $('meterBarWrap').setAttribute('aria-valuenow', String(r.percent));
    $('statLength').textContent = String(r.length);
    $('statPool').textContent = String(r.pool);
    $('statEntropy').textContent = Math.round(r.rawEntropy) + ' bits';
    $('statAdjusted').textContent = Math.round(r.adjustedEntropy) + ' bits';

    var charsetList = $('charsetList');
    charsetList.textContent = '';
    if (!pw) {
      charsetList.appendChild(listItem(ICON_WARN, 'Type a password to see which character sets it uses.', 'warn'));
    } else {
      r.sets.forEach(function (s) {
        charsetList.appendChild(listItem(s.used ? ICON_OK : ICON_BAD,
          s.name + (s.used ? ' - used' : ' - not used'), s.used ? 'good' : 'bad'));
      });
    }

    var patternList = $('patternList');
    patternList.textContent = '';
    if (!pw) {
      patternList.appendChild(listItem(ICON_WARN, 'Pattern results appear here.', 'warn'));
    } else if (!r.penalties.length) {
      patternList.appendChild(listItem(ICON_OK, 'No common password, dictionary word, sequence, keyboard walk or repeat pattern found.', 'good'));
    } else {
      r.penalties.forEach(function (p) {
        patternList.appendChild(listItem(ICON_BAD,
          p.reason + (p.bits ? ' (about -' + p.bits + ' bits)' : ''), 'bad'));
      });
    }

    var body = $('crackBody');
    body.textContent = '';
    crackTimes(r.adjustedEntropy).forEach(function (c) {
      var tr = document.createElement('tr');
      [c.name, c.rateText, pw ? formatDuration(c.seconds) : '-'].forEach(function (text) {
        var td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });

    var tips = $('tipsList');
    tips.textContent = '';
    (pw ? r.tips : ['Length beats complexity: a long passphrase of unrelated words is strong and easier to remember.'])
      .forEach(function (tip) {
        var li = document.createElement('li');
        li.textContent = tip;
        tips.appendChild(li);
      });
    return r;
  }

  function init() {
    var input = $('pwInput');
    input.addEventListener('input', function () { render(input.value); });
    $('toggleShow').addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      this.textContent = show ? 'Hide' : 'Show';
    });
    $('clearBtn').addEventListener('click', function () {
      input.value = '';
      render('');
      input.focus();
    });
    Array.prototype.forEach.call(document.querySelectorAll('.sample'), function (btn) {
      btn.addEventListener('click', function () {
        input.value = btn.getAttribute('data-pw');
        render(input.value);
      });
    });

    var lengthInput = $('genLength');
    lengthInput.addEventListener('input', function () {
      $('genLengthVal').textContent = lengthInput.value;
    });
    $('genBtn').addEventListener('click', function () {
      var classes = [];
      if ($('optLower').checked) classes.push('lower');
      if ($('optUpper').checked) classes.push('upper');
      if ($('optDigit').checked) classes.push('digit');
      if ($('optSymbol').checked) classes.push('symbol');
      $('genError').textContent = '';
      $('copyMsg').textContent = '';
      try {
        $('genOutput').value = generatePassword(parseInt(lengthInput.value, 10), classes);
      } catch (err) {
        $('genError').textContent = err.message;
        $('genOutput').value = '';
      }
    });
    $('copyBtn').addEventListener('click', function () {
      var value = $('genOutput').value;
      if (!value) { $('copyMsg').textContent = 'Generate a password first.'; return; }
      copyText(value, function (ok) {
        $('copyMsg').textContent = ok ? 'Copied to clipboard.' : 'Copy failed. Select the password and copy it manually.';
      });
    });
    $('useBtn').addEventListener('click', function () {
      if (!$('genOutput').value) { $('copyMsg').textContent = 'Generate a password first.'; return; }
      input.value = $('genOutput').value;
      render(input.value);
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    render('');
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      return;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    done(ok);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PSA = { analyze: analyze, crackTimes: crackTimes, formatDuration: formatDuration, generatePassword: generatePassword };
})();
